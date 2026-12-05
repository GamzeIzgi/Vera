## Querying databases
If you need to access a database, you can use the `sql` template tag. This variable is already connected to your database. You can use it to run queries.

For example, you can fetch all users from the "users" table with the following code:
```typescript
import sql from "@/app/api/utils/sql";

export async function GET() {
  const users = await sql`SELECT * FROM users`;
  return Response.json({ users });
}
```

### Query with parameters
```typescript
import sql from "@/app/api/utils/sql";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const users = await sql`SELECT * FROM users WHERE id = ${id}`;
  return Response.json({ user: users[0] ?? null });
}
```

### Insert and return
```typescript
import sql from "@/app/api/utils/sql";

export async function POST(request: Request) {
  const body = await request.json();
  const result = await sql`
    INSERT INTO users (name, email)
    VALUES (${body.name}, ${body.email})
    RETURNING *
  `;
  return Response.json({ user: result[0] });
}
```

NOTES:
- All queries are escaped by default, so you don't need to worry about SQL injection attacks.
