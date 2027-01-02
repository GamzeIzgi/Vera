// HeyVera — Impressum / Legal notice (§ 5 DDG, § 18 MStV). Public page.
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Impressum",
  alternates: { canonical: "/impressum" },
  description: "Legal notice for HeyVera (heyvera.live).",
};

const CONTACT = "info@heyvera.live";

function Address() {
  return (
    <p>
      Gamze Izgi
      <br />
      Rückertstraße 22
      <br />
      91074 Herzogenaurach
      <br />
      Deutschland
    </p>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-7">
      <h2 className="text-[17px] font-semibold">{title}</h2>
      <div className="mt-2 flex flex-col gap-3 text-[15px] leading-[1.65] opacity-90">{children}</div>
    </section>
  );
}

export default function ImpressumPage() {
  const mail = (
    <a className="underline" href={`mailto:${CONTACT}`}>
      {CONTACT}
    </a>
  );
  return (
    <main className="mx-auto max-w-[720px] px-5 py-12">
      <a href="/" className="text-[14px] opacity-70 hover:opacity-100">
        ← HeyVera
      </a>

      <h1 className="mt-6 text-[28px] font-bold">Impressum</h1>

      <Block title="Angaben gemäß § 5 DDG">
        <Address />
      </Block>
      <Block title="Kontakt">
        <p>E-Mail: {mail}</p>
      </Block>
      <Block title="Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV">
        <Address />
      </Block>
      <Block title="Verbraucherstreitbeilegung">
        <p>
          Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer
          Verbraucherschlichtungsstelle teilzunehmen.
        </p>
      </Block>

      <hr className="my-12 opacity-20" />

      <h1 className="text-[28px] font-bold">Legal notice</h1>
      <Block title="Provider">
        <Address />
      </Block>
      <Block title="Contact">
        <p>Email: {mail}</p>
      </Block>
      <Block title="Responsible for content">
        <p>Gamze Izgi, address as above.</p>
      </Block>
      <Block title="Consumer dispute resolution">
        <p>We are neither willing nor obliged to take part in dispute resolution proceedings before a consumer arbitration board.</p>
      </Block>
      <p className="mt-10 text-[14px] opacity-70">
        <a className="underline" href="/privacy">
          Privacy Policy
        </a>
      </p>
    </main>
  );
}
