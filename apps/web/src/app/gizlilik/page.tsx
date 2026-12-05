// Vera — Gizlilik Politikası / Privacy Policy (public page, no sign-in needed).
// Linked from the Google sign-in consent screen and the App Store listing.

const CONTACT = "gamzeizgi@gmail.com";
const UPDATED = "5 Aralık 2026";
const UPDATED_EN = "December 5, 2026";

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
        ← Vera
      </a>

      <h1 className="mt-6 text-[28px] font-bold">Gizlilik Politikası</h1>
      <p className="mt-2 text-[14px] opacity-70">Son güncelleme: {UPDATED}</p>

      <Section title="Vera nedir?">
        <p>
          Vera (heyvera.live), yüklediğiniz belgeleri sesli anlatıma dönüştüren bir okuma
          asistanıdır. Bu politika, Vera'nın web sitesi ve mobil uygulaması için hangi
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
        <p>Vera'yı çalıştırmak için şu hizmetleri kullanıyoruz:</p>
        <ul className="list-disc pl-5">
          <li>
            <strong>Google (Gemini API):</strong> belge metninden anlatım metni ve ses üretmek
            için. Belge içeriği bu amaçla Google'a gönderilir.
          </li>
          <li>
            <strong>Google ile Giriş:</strong> Google hesabınızla giriş yapmayı seçerseniz.
          </li>
          <li>
            <strong>Vercel:</strong> web sitesi ve uygulama sunucusu.
          </li>
          <li>
            <strong>Neon:</strong> veritabanı (Avrupa Birliği, Frankfurt).
          </li>
          <li>
            <strong>Cloudflare R2:</strong> yüklenen dosyaların ve ses dosyalarının saklanması.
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
          sildiğinizde, o belgeye ait metinler, anlatımlar ve dinleme ilerlemesi silinir.
        </p>
        <p>
          Hesabınızın ve ona bağlı tüm verilerin (yüklenen dosyalar ve ses dosyaları dahil)
          silinmesini istemek için <a className="underline" href={`mailto:${CONTACT}`}>{CONTACT}</a>{" "}
          adresine kayıtlı e-posta adresinizden yazabilirsiniz. Talebinizi en geç 30 gün
          içinde yerine getiririz.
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
        <p>Vera 13 yaşın altındaki çocuklara yönelik değildir.</p>
      </Section>

      <Section title="Değişiklikler ve iletişim">
        <p>
          Bu politikayı güncellersek bu sayfadaki tarihi değiştiririz. Sorularınız için:{" "}
          <a className="underline" href={`mailto:${CONTACT}`}>{CONTACT}</a>
        </p>
      </Section>

      <hr className="my-12 opacity-20" />

      <div lang="en">
        <h1 className="text-[24px] font-bold">Privacy Policy (English)</h1>
        <p className="mt-2 text-[14px] opacity-70">Last updated: {UPDATED_EN}</p>

        <Section title="What we collect">
          <p>
            Vera (heyvera.live) turns documents you upload into narrated audio. We collect
            your account details (name, email, and a hashed password if you sign up with
            email, or the name, email and profile picture Google shares if you sign in with
            Google), the documents you upload and the text and images extracted from them,
            the narration scripts and audio created for you, your listening progress, and
            session details (IP address and browser) to keep your sign-in secure. We do not
            show ads, track you for advertising, or sell your data.
          </p>
        </Section>

        <Section title="How we use it and who processes it">
          <p>
            We use this data only to provide the service. Document content is sent to Google
            (Gemini API) to generate narration scripts and audio. The app runs on Vercel,
            stores data in a Neon database (EU, Frankfurt) and stores files in Cloudflare R2.
            These providers process data only to serve us; some may store it outside Türkiye
            and the EU.
          </p>
        </Section>

        <Section title="Retention, deletion and your rights">
          <p>
            We keep your data while your account is open. Deleting a document in the app
            removes its texts, narrations and listening progress. To delete your account and
            all related data, including uploaded and audio files, email{" "}
            <a className="underline" href={`mailto:${CONTACT}`}>{CONTACT}</a> from your
            account's email address; we act on requests within 30 days. Under KVKK and the
            GDPR you may request access to, correction, deletion or restriction of your data.
            Vera is not intended for children under 13.
          </p>
        </Section>
      </div>
    </main>
  );
}
