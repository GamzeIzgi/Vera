import { neon } from '@neondatabase/serverless';
import { getPgPool, isNeonDatabaseUrl } from '@/lib/database';

type Row = Record<string, any>;

export type TransactionOptions = {
  isolationLevel?: 'ReadUncommitted' | 'ReadCommitted' | 'RepeatableRead' | 'Serializable';
  readOnly?: boolean;
  deferrable?: boolean;
};

type QueryText = { text: string; params: unknown[] };

/** Runs queries on whichever database DATABASE_URL points at. */
type Executor = {
  query: (text: string, params: unknown[]) => Promise<Row[]>;
  transaction: (queries: QueryText[], options: TransactionOptions) => Promise<Row[][]>;
};

const MISSING_DATABASE_URL =
  'DATABASE_URL is not set. See "Database" in MIGRATION.md for how to set up a database.';

/**
 * A query that runs when awaited, like the Neon driver's queries, so it can
 * also be collected into sql.transaction([...]) without running first.
 */
class PendingQuery implements PromiseLike<Row[]> {
  private result: Promise<Row[]> | null = null;

  constructor(
    readonly text: string,
    readonly params: unknown[],
    private readonly execute: (text: string, params: unknown[]) => Promise<Row[]>
  ) {}

  private run() {
    this.result ??= this.execute(this.text, this.params);
    return this.result;
  }

  then<TResult1 = Row[], TResult2 = never>(
    onFulfilled?: ((rows: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
    onRejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ) {
    return this.run().then(onFulfilled, onRejected);
  }

  catch<TResult = never>(onRejected?: ((reason: unknown) => TResult | PromiseLike<TResult>) | null) {
    return this.run().catch(onRejected);
  }

  finally(onFinally?: (() => void) | null) {
    return this.run().finally(onFinally);
  }
}

function toQuery(textOrStrings: string | TemplateStringsArray, values: unknown[]): QueryText {
  if (typeof textOrStrings === 'string') {
    const params = values[0];
    return { text: textOrStrings, params: Array.isArray(params) ? params : [] };
  }
  let text = textOrStrings[0] ?? '';
  values.forEach((_value, index) => {
    text += '$' + (index + 1) + (textOrStrings[index + 1] ?? '');
  });
  return { text, params: values };
}

function beginStatement({ isolationLevel, readOnly, deferrable }: TransactionOptions) {
  const isolation = {
    ReadUncommitted: ' ISOLATION LEVEL READ UNCOMMITTED',
    ReadCommitted: ' ISOLATION LEVEL READ COMMITTED',
    RepeatableRead: ' ISOLATION LEVEL REPEATABLE READ',
    Serializable: ' ISOLATION LEVEL SERIALIZABLE',
  };
  return (
    'BEGIN' +
    (isolationLevel ? isolation[isolationLevel] : '') +
    (readOnly === undefined ? '' : readOnly ? ' READ ONLY' : ' READ WRITE') +
    (deferrable ? ' DEFERRABLE' : '')
  );
}

function createNeonExecutor(connectionString: string): Executor {
  const neonSql = neon(connectionString);
  return {
    query: (text, params) => neonSql(text, params),
    transaction: (queries, options) =>
      neonSql.transaction(
        queries.map(({ text, params }) => neonSql(text, params)),
        options
      ),
  };
}

function requirePgPool() {
  const pool = getPgPool();
  if (!pool) {
    throw new Error('Expected a node-postgres pool for a non-Neon DATABASE_URL');
  }
  return pool;
}

function createPgExecutor(): Executor {
  return {
    query: async (text, params) => (await requirePgPool().query(text, params)).rows,
    transaction: async (queries, options) => {
      const client = await requirePgPool().connect();
      try {
        await client.query(beginStatement(options));
        const results: Row[][] = [];
        for (const { text, params } of queries) {
          results.push((await client.query(text, params)).rows);
        }
        await client.query('COMMIT');
        return results;
      } catch (error) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          console.error('Rolling back the transaction failed:', rollbackError);
        });
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

const missingDatabaseExecutor: Executor = {
  query: () => Promise.reject(new Error(MISSING_DATABASE_URL)),
  transaction: () => Promise.reject(new Error(MISSING_DATABASE_URL)),
};

function createExecutor(connectionString: string | undefined): Executor {
  if (!connectionString) {
    return missingDatabaseExecutor;
  }
  return isNeonDatabaseUrl(connectionString)
    ? createNeonExecutor(connectionString)
    : createPgExecutor();
}

function createQueryBuilder(execute: (text: string, params: unknown[]) => Promise<Row[]>) {
  return (textOrStrings: string | TemplateStringsArray, ...values: unknown[]) => {
    const { text, params } = toQuery(textOrStrings, values);
    return new PendingQuery(text, params, execute);
  };
}

const runOnlyInTransaction = () =>
  Promise.reject(
    new Error('Queries built inside sql.transaction() must be returned in the array, not awaited.')
  );

/**
 * The same helper as Anything's Neon one: tagged template, sql(text, params),
 * sql.query and sql.transaction, each resolving to rows. The transaction
 * callback may return the queries or a Promise of them.
 */
function createSql(executor: Executor) {
  return Object.assign(createQueryBuilder(executor.query), {
    query: createQueryBuilder(executor.query),
    async transaction(
      queriesOrFn:
        | PendingQuery[]
        | ((txn: ReturnType<typeof createQueryBuilder>) => PendingQuery[] | Promise<PendingQuery[]>),
      options: TransactionOptions = {}
    ) {
      const queries = await (typeof queriesOrFn === 'function'
        ? queriesOrFn(createQueryBuilder(runOnlyInTransaction))
        : queriesOrFn);
      for (const query of queries) {
        if (!(query instanceof PendingQuery)) {
          throw new TypeError('sql.transaction() expects queries created with sql');
        }
      }
      return executor.transaction(
        queries.map(({ text, params }) => ({ text, params })),
        options
      );
    },
  });
}

const sql = createSql(createExecutor(process.env.DATABASE_URL));

export type Sql = typeof sql;

export default sql;
