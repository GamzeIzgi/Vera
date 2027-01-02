// HeyVera — Privacy Policy, English first, Turkish below (public page, no sign-in needed).
// Linked from the Google sign-in consent screen and the App Store listing.

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "What HeyVera collects, how it is used, who processes it and how to delete it. In English and Turkish.",
  alternates: { canonical: "/privacy" },
};

const CONTACT = "info@heyvera.live";
const UPDATED = "2 Ocak 2027";
const UPDATED_EN = "January 2, 2027";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-[18px] font-semibold">{title}</h2>
      <div className="mt-3 flex flex-col gap-3 text-[15px] leading-[1.65] opacity-90">
        {children}
      </div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-[720px] px-5 py-12">
      <a href="/" className="text-[14px] opacity-70 hover:opacity-100">
        ← HeyVera
      </a>

      <h1 className="mt-6 text-[28px] font-bold">Privacy Policy</h1>
      <p className="mt-2 text-[14px] opacity-70">Last updated: {UPDATED_EN}</p>

      <Section title="What is HeyVera?">
        <p>
          HeyVera (heyvera.live) is a reading assistant that turns the documents you upload into
          narrated audio. This policy explains what information we collect for HeyVera's website
          and mobile app and how we use it.
        </p>
      </Section>

      <Section title="What we collect">
        <ul className="list-disc pl-5">
          <li>
            <strong>Account details:</strong> your name, email address and, if you sign up
            with email, your password (stored only as an irreversible hash). If you sign in
            with Google, the name, email and profile picture Google shares.
          </li>
          <li>
            <strong>Documents you upload:</strong> PDF and PowerPoint files and the text and
            images extracted from them.
          </li>
          <li>
            <strong>Generated content:</strong> the narration scripts and audio files created
            for your documents.
          </li>
          <li>
            <strong>Listening progress:</strong> where you stopped, so you can continue later.
          </li>
          <li>
            <strong>Language:</strong> the language you use HeyVera in, so our emails reach you in
            that language.
          </li>
          <li>
            <strong>Session details:</strong> the IP address and browser of the device you
            sign in from, to keep your session secure.
          </li>
        </ul>
        <p>We do not show ads, track you for advertising, or sell your data.</p>
      </Section>

      <Section title="How we use it">
        <p>
          We use your information only to provide the service: to create and protect your
          account, to process your documents and turn them into audio (including
          translating them when you choose another language), and to keep your library and
          listening progress.
        </p>
      </Section>

      <Section title="Service providers">
        <p>We use these services to run HeyVera:</p>
        <ul className="list-disc pl-5">
          <li>
            <strong>Google (Gemini API):</strong> to write narration scripts and translations
            and to create audio. Document content is sent to Google for this purpose.
          </li>
          <li>
            <strong>Sign in with Google:</strong> if you choose to sign in with your Google
            account.
          </li>
          <li>
            <strong>Sign in with Apple:</strong> if you choose to sign in with your Apple ID in
            the iPhone app. Apple shares your name and an email address (which can be a private
            relay address).
          </li>
          <li>
            <strong>Vercel:</strong> website and app server, and anonymous visitor statistics
            (Vercel Web Analytics, without cookies: page views, referring site, country and
            device type).
            If you choose a language, a cookie remembers that choice for a year.
            The iPhone app also counts four steps once per install (first open, sample played,
            sign-in tapped, first document). We keep only daily totals by app version and
            country, without a user, device ID or IP address.
          </li>
          <li>
            <strong>Neon:</strong> database (European Union, Frankfurt).
          </li>
          <li>
            <strong>Stripe:</strong> payments for paid plans. Stripe is the seller of record for
            subscriptions (Stripe Managed Payments) and processes your payment and billing
            details; HeyVera does not see or store your card number.
          </li>
          <li>
            <strong>Apple (App Store) and RevenueCat:</strong> subscriptions bought in the iPhone
            app are paid through your Apple ID; Apple processes the payment. RevenueCat keeps
            track of these subscriptions and receives your HeyVera user ID and the purchase details,
            not your payment details.
          </li>
          <li>
            <strong>Cloudflare R2:</strong> storage for uploaded files and audio files.
          </li>
          <li>
            <strong>Resend:</strong> sending emails about your account: the welcome email and up
            to three short emails during and right after your trial week (tips, a reminder before
            the trial ends). Every one of these has an unsubscribe link. Resend receives your email
            address and name.
          </li>
        </ul>
        <p>
          These providers process your information only to provide their service to us.
          Some of them may have servers outside Türkiye and the European Union.
        </p>
      </Section>

      <Section title="Retention and deletion">
        <p>
          We keep your information while your account is open. When you delete a document in
          the app, its texts, narrations, listening progress and stored files are deleted.
        </p>
        <p>
          You can delete your account at any time in the app under <strong>Account → Delete account</strong>. This immediately deletes your account and all related data,
          including uploaded files, images and audio files. You can also email{" "}
          <a className="underline" href={`mailto:${CONTACT}`}>{CONTACT}</a> from the email
          address of your account; we act on requests within 30 days.
        </p>
      </Section>

      <Section title="Your rights">
        <p>
          Under the Turkish Personal Data Protection Law (KVKK, No. 6698) and the EU General
          Data Protection Regulation (GDPR), you have the right to access your data and to
          ask for it to be corrected, deleted or its processing restricted. Write to us to use
          these rights.
        </p>
      </Section>

      <Section title="Children">
        <p>HeyVera is not intended for children under 13.</p>
      </Section>

      <Section title="Changes and contact">
        <p>
          If we update this policy, we change the date on this page. Questions:{" "}
          <a className="underline" href={`mailto:${CONTACT}`}>{CONTACT}</a>
        </p>
        <p>
          Responsible for data processing (controller): Gamze Izgi, Rückertstraße 22, 91074
          Herzogenaurach, Germany. See also the <a className="underline" href="/impressum">Impressum</a>.
        </p>
      </Section>

      <hr className="my-12 opacity-20" />

      <div lang="tr">
        <h1 className="text-[24px] font-bold">Gizlilik Politikası (Türkçe)</h1>
        <p className="mt-2 text-[14px] opacity-70">Son güncelleme: {UPDATED}</p>

        <Section title="HeyVera nedir?">
          <p>
            HeyVera (heyvera.live), yüklediğiniz belgeleri sesli anlatıma dönüştüren bir okuma
            asistanıdır. Bu politika, HeyVera'nın web sitesi ve mobil uygulaması için hangi
            bilgileri topladığımızı ve nasıl kullandığımızı açıklar.
          </p>
        </Section>

        <Section title="Topladığımız bilgiler">
          <ul className="list-disc pl-5">
            <li>
              <strong>Hesap bilgileri:</strong> adınız, e-posta adresiniz ve e-posta ile kayıt
              olduysanız şifreniz (şifreler geri döndürülemez biçimde, şifrelenmiş olarak saklanır).
              Google ile giriş yaparsanız Google'ın paylaştığı ad, e-posta ve profil fotoğrafı.
            </li>
            <li>
              <strong>Yüklediğiniz belgeler:</strong> PDF ve benzeri dosyalar, bunlardan
              çıkarılan metin ve görseller.
            </li>
            <li>
              <strong>Oluşturulan içerik:</strong> belgeleriniz için hazırlanan anlatım metinleri
              ve ses dosyaları.
            </li>
            <li>
              <strong>Dinleme ilerlemesi:</strong> hangi bölümde kaldığınız, böylece kaldığınız
              yerden devam edebilirsiniz.
            </li>
            <li>
              <strong>Dil:</strong> HeyVera'yı kullandığınız dil, size e-postaları o dilde
              gönderebilmek için.
            </li>
            <li>
              <strong>Oturum bilgileri:</strong> giriş yaptığınız cihazın IP adresi ve tarayıcı
              bilgisi, güvenli oturum için.
            </li>
          </ul>
          <p>
            Reklam göstermiyoruz, reklam amaçlı takip yapmıyoruz ve bilgilerinizi satmıyoruz.
          </p>
        </Section>

        <Section title="Bilgileri nasıl kullanıyoruz?">
          <p>
            Bilgilerinizi yalnızca hizmeti sunmak için kullanırız: hesabınızı açmak ve korumak,
            belgelerinizi işleyip sesli anlatıma dönüştürmek, kütüphanenizi ve dinleme
            ilerlemenizi saklamak.
          </p>
        </Section>

        <Section title="Hizmet sağlayıcılarımız">
          <p>HeyVera'yı çalıştırmak için şu hizmetleri kullanıyoruz:</p>
          <ul className="list-disc pl-5">
            <li>
              <strong>Google (Gemini API):</strong> belge metninden anlatım metni ve ses üretmek
              için. Belge içeriği bu amaçla Google'a gönderilir.
            </li>
            <li>
              <strong>Google ile Giriş:</strong> Google hesabınızla giriş yapmayı seçerseniz.
            </li>
            <li>
              <strong>Apple ile Giriş:</strong> iPhone uygulamasında Apple kimliğinizle giriş yapmayı seçerseniz. Apple adınızı ve bir e-posta adresini (gizli yönlendirme adresi olabilir) paylaşır.
            </li>
            <li>
              <strong>Vercel:</strong> web sitesi ve uygulama sunucusu; ayrıca çerez kullanmayan anonim ziyaretçi istatistikleri (Vercel Web Analytics: sayfa görüntüleme, gelinen site, ülke ve cihaz türü). Bir dil seçerseniz bu seçim bir yıl boyunca bir çerezde saklanır. iPhone uygulaması ayrıca dört adımı kurulum başına bir kez sayar (ilk açılış, örneğin dinlenmesi, giriş düğmesine basılması, ilk doküman). Yalnızca uygulama sürümüne ve ülkeye göre günlük toplamları tutarız; kullanıcı, cihaz kimliği ya da IP adresi saklamayız.
          </li>
            <li>
              <strong>Neon:</strong> veritabanı (Avrupa Birliği, Frankfurt).
            </li>
            <li>
              <strong>Stripe:</strong> ücretli planların ödemeleri. Abonelik satışlarında satıcı Stripe'tır (Stripe Managed Payments); ödeme ve fatura bilgilerinizi Stripe işler, HeyVera kart numaranızı görmez ve saklamaz.
            </li>
            <li>
              <strong>Apple (App Store) ve RevenueCat:</strong> iPhone uygulamasında alınan abonelikler Apple kimliğiniz üzerinden ödenir, ödemeyi Apple işler. RevenueCat bu abonelikleri takip eder; HeyVera kullanıcı kimliğinizi ve satın alma bilgilerini alır, ödeme bilgilerinizi almaz.
            </li>
            <li>
              <strong>Cloudflare R2:</strong> yüklenen dosyaların ve ses dosyalarının saklanması.
            </li>
            <li>
              <strong>Resend:</strong> hesabınızla ilgili e-postaların gönderilmesi: hoş geldin e-postası ve deneme haftası sırasında ve hemen sonrasında en fazla üç kısa e-posta (ipuçları, deneme bitmeden önce hatırlatma). Her birinde abonelikten çıkma bağlantısı vardır. Resend e-posta adresinizi ve adınızı alır.
            </li>
          </ul>
          <p>
            Bu sağlayıcılar bilgilerinizi yalnızca bize hizmet vermek için işler. Bazı
            sağlayıcıların sunucuları Türkiye ve Avrupa Birliği dışında olabilir.
          </p>
        </Section>

        <Section title="Saklama ve silme">
          <p>
            Bilgilerinizi hesabınız açık olduğu sürece saklarız. Bir belgeyi uygulamadan
            sildiğinizde, o belgeye ait metinler, anlatımlar, dinleme ilerlemesi ve saklanan
            dosyalar silinir.
          </p>
          <p>
            Hesabınızı istediğiniz zaman uygulamada <strong>Account → Delete account</strong>{" "}
            bölümünden silebilirsiniz. Bu işlem hesabınızı ve ona bağlı tüm verileri (yüklenen
            dosyalar, görseller ve ses dosyaları dahil) hemen siler. Dilerseniz{" "}
            <a className="underline" href={`mailto:${CONTACT}`}>{CONTACT}</a> adresine kayıtlı
            e-posta adresinizden de yazabilirsiniz; talebinizi en geç 30 gün içinde yerine
            getiririz.
          </p>
        </Section>

        <Section title="Haklarınız">
          <p>
            6698 sayılı KVKK ve Avrupa Birliği Genel Veri Koruma Tüzüğü (GDPR) kapsamında
            verilerinize erişme, düzeltilmesini, silinmesini ve işlenmesinin kısıtlanmasını
            isteme haklarına sahipsiniz. Bu haklarınızı kullanmak için bize yazın.
          </p>
        </Section>

        <Section title="Çocuklar">
          <p>HeyVera 13 yaşın altındaki çocuklara yönelik değildir.</p>
        </Section>

        <Section title="Değişiklikler ve iletişim">
          <p>
            Bu politikayı güncellersek bu sayfadaki tarihi değiştiririz. Sorularınız için:{" "}
            <a className="underline" href={`mailto:${CONTACT}`}>{CONTACT}</a>
          </p>
          <p>
            Veri işlemeden sorumlu: Gamze Izgi, Rückertstraße 22, 91074 Herzogenaurach, Almanya.
            Ayrıca bkz. <a className="underline" href="/impressum">Impressum</a>.
          </p>
        </Section>
      </div>
    </main>
  );
}
