// The guides in Turkish ("sen", "doküman", like the rest of the site). `en` is the same
// page in English. The titles use what people search for.
import type { Guide } from "./guides";

export const GUIDES_TR: Guide[] = [
  {
    slug: "pdf-sesli-okuma",
    en: "pdf-to-audio",
    title: "PDF sesli okuma: PDF'ini dinle",
    h1: "PDF'ini okuma, dinle.",
    description:
      "PDF'ini yükle ve dinle: kelimesi kelimesine, sade bir dille açıklanmış ya da beş dakikada özetlenmiş. Taranmış PDF'ler ve grafikler dahil, 10 dilde.",
    lede:
      "PDF'ini yükle, oynat tuşuna bas. HeyVera onu kelimesi kelimesine okur, sade bir dille açıklar ya da kısaca özetler. Yalnızca ihtiyacın olan sayfaları seçebilirsin.",
    sections: [
      {
        h: "Satır satır okuyan bir sesten fazlası",
        p: [
          "Çoğu sesli okuma programı metni satır satır okur; sayfa numaraları, dipnotlar ve tablo parçaları da araya karışır. HeyVera önce dokümanın yapısını çıkarır, sonra onu aralarında geçiş yapabildiğin bölümler hâlinde anlatır.",
          "Grafikleri, şemaları ve fotoğrafları da sesli tarif edebilir. Böylece görsellerle dolu bir raporu yalnızca dinleyerek de anlarsın.",
        ],
      },
      {
        h: "Yalnızca ihtiyacın olan sayfalar",
        p: ["Başlamadan önce sayfa aralığını seç. Örneğin 80 sayfalık bir raporda 12 ile 18 arasını seçersen HeyVera yalnızca o sayfaları okur."],
      },
      {
        h: "Taranmış PDF'ler de olur",
        p: ["Taranmış sözleşmeler, eski fotokopiler ve fotoğrafı çekilmiş sayfalar metin tanımayla okunur. PDF'teki yazının seçilebilir olması gerekmez."],
      },
      {
        h: "Dinlerken sayfayı gör",
        p: ["PDF'lerde ve fotoğraflarda, o an okunan sayfa ekranda görünür. Aradığın yere gitmek için çubuğu sürüklemen yeterli."],
      },
    ],
    steps: [
      ["PDF'ini yükle", "25 MB'a kadar dosyalar, taranmış PDF'ler dahil."],
      ["Nasıl dinleyeceğini seç", "Oku, Açıkla ya da Özetle; dil ve sayfalar."],
      ["Oynat tuşuna bas", "İlk bölüm kısa sürede başlar. Kalanı sen dinlerken hazırlanır."],
    ],
    faq: [
      [
        "PDF'i sesli okutmak ücretsiz mi?",
        "Her hesap, 3 saat yeni sesle ücretsiz bir deneme haftasıyla başlar. Sonra her ay 30 dakika ücretsiz yeni ses hakkın olur. Hazırladığın sesleri yeniden dinlemek her zaman ücretsizdir.",
      ],
      [
        "iPhone'da da çalışıyor mu?",
        "Evet. HeyVera'nın iPhone uygulaması var, tarayıcıda da çalışır. Uygulamada sesleri kaydedip internet olmadan dinleyebilirsin.",
      ],
      [
        "Yabancı dildeki bir PDF'i Türkçe okuyabilir mi?",
        "Evet. HeyVera Türkçe, İngilizce, Almanca, Fransızca, İspanyolca, İtalyanca, Portekizce, Felemenkçe, Lehçe ve Endonezce konuşur. Dokümanı okumadan önce bu dillerden birine çevirebilir.",
      ],
      [
        "PDF'imi kimler görebilir?",
        "Yalnızca sen. Anlatımı yazmak ve seslendirmek için dokümanlar yapay zekâ sağlayıcımızda işlenir, asla paylaşılmaz. Bir dokümanı ya da hesabının tamamını istediğin an silebilirsin.",
      ],
    ],
    closing: "Sıradaki PDF'in yola hazır.",
  },
  {
    slug: "ders-notu-dinleme",
    en: "listen-to-lecture-notes",
    title: "Ders notlarını sesli dinle",
    h1: "Dinleyerek çalış.",
    description:
      "Ders notlarını, slaytları ve makaleleri sese dönüştür. Okula giderken sade bir dille açıklamasını dinle, sınavdan önce kısa özetiyle tekrar et.",
    lede:
      "Ders slaytlarını, notlarını ya da bu haftanın okumasını ekle. HeyVera bölüm bölüm, sade bir dille açıklar. Otobüste, sporda ya da yürürken çalışabilirsin.",
    sections: [
      {
        h: "Slaytlar okunmaz, açıklanır",
        p: ["Ders slaytları çoğunlukla kısa maddelerden oluşur. Olduğu gibi okununca pek bir şey anlatmaz. Açıkla seçeneğinde HeyVera maddeleri birbirine bağlayarak konuyu anlatır, slaytlardaki grafik ve şemaları da tarif eder."],
      },
      {
        h: "Sınavdan önce beş dakikalık tekrar",
        p: ["Özetle seçeneği ana mesajı, önemli noktaları ve gereken sayıları en fazla beş dakikada verir. Her ders için bir özet hazırla, sınavdan önce arka arkaya dinle."],
      },
      {
        h: "İki anlatıcılı podcast olarak",
        p: ["Sohbet dinleyerek daha iyi öğreniyorsan konuyu iki anlatıcı konuşsun, kendi dersinin podcast'i gibi. Deneme haftasında, Plus ve Pro'da var."],
      },
      {
        h: "Yabancı dilde okuyanlar için",
        p: ["İngilizce bir makaleyi İngilizce dinle ya da önce Türkçeye çevrilsin. HeyVera 10 dil konuşur."],
      },
    ],
    steps: [
      ["Slaytını ya da notunu ekle", "PDF, PowerPoint, Word, ders notunun fotoğrafı ya da paylaşılan bir Google Dokümanı."],
      ["Açıkla ya da Özetle'yi seç", "Ayrıntılı anlatım ya da beş dakikalık tekrar."],
      ["İstediğin yerde dinle", "Bölümler arasında geç, yeniden ücretsiz dinle."],
    ],
    faq: [
      ["PowerPoint slaytlarını okuyabilir mi?", "Evet. PowerPoint dosyaları ve paylaşılan Google Slaytlar desteklenir. Slaytın PDF hâli de olur."],
      ["Basılı ders notunun fotoğrafını çekebilir miyim?", "Evet. Sayfanın fotoğrafını çek, HeyVera üzerindeki yazıyı okusun."],
      ["Öğrenciler için ücreti ne kadar?", "Ücretsiz başlayabilirsin: 3 saat sesle bir deneme haftası, sonra her ay 30 dakika ücretsiz. Plus, ayda 8 saat için 7,99 €."],
    ],
    closing: "Okuma listen, dersten önce hazır.",
  },
  {
    slug: "rapor-ozetleme",
    en: "report-summary-audio",
    title: "Rapor özetleme: beş dakikada dinle",
    h1: "Raporu toplantıdan önce dinle.",
    description:
      "Uzun bir raporun, sunumun ya da sözleşmenin sesli özetini beş dakikada dinle. İstersen sade bir dille, bölüm bölüm açıklamasını da dinleyebilirsin.",
    lede:
      "40 sayfalık bir rapor, bir sunum ya da bir sözleşme: HeyVera ondan, ana mesajı ve önemli sayıları içeren, en fazla beş dakikalık sesli bir özet çıkarır. Toplantıya giderken dinle.",
    sections: [
      {
        h: "Beş dakikada en önemlisi",
        p: ["Özetle seçeneği ana mesajı, önemli noktaları ve bilmen gereken sayıları söyler."],
      },
      {
        h: "Gerektiğinde ayrıntılar",
        p: ["Açıkla seçeneği dokümanı bölüm bölüm, sade bir dille anlatır; grafikleri de tarif eder. Seni ilgilendiren bölüme doğrudan geçebilirsin."],
      },
      {
        h: "Yalnızca önemli sayfalar",
        p: ["Bir sayfa aralığı seç, örneğin yalnızca mali tabloların olduğu bölümü, ve sadece orayı dinle."],
      },
      {
        h: "Özeti Word olarak indir",
        p: ["Deneme haftasında, Plus ve Pro'da metni Word dosyası olarak da indirebilirsin."],
      },
    ],
    steps: [
      ["Dokümanı ekle", "PDF, Word, PowerPoint; bir web yazısının ya da paylaşılan bir Google Dokümanı'nın bağlantısı."],
      ["Özetle ya da Açıkla'yı seç", "Kısa bir özet ya da ayrıntılı anlatım."],
      ["İki toplantı arasında dinle", "Arabada, trende ya da yürürken."],
    ],
    faq: [
      ["Dokümanım gizli kalıyor mu?", "Evet. Dokümanlarını yalnızca sen görebilirsin. Anlatımı yazmak ve seslendirmek için yapay zekâ sağlayıcımızda işlenir, asla paylaşılmaz. İstediğin an silebilirsin."],
      ["Doküman ne kadar uzun olabilir?", "Dosya başına 25 MB'a kadar. Uzun dokümanlarda ihtiyacın olan sayfaları seç."],
      ["Başka bir dilde özetleyebilir mi?", "Evet. Örneğin İngilizce ya da Almanca bir raporun Türkçe özetini dinleyebilirsin. HeyVera 10 dil konuşur."],
    ],
    closing: "Toplantıya hazır gir.",
  },
  {
    slug: "fotograftan-sesli-okuma",
    en: "read-printed-page-aloud",
    title: "Fotoğraftaki yazıyı sesli okutma",
    h1: "Fotoğrafını çek, dinle.",
    description:
      "Basılı bir sayfanın, mektubun ya da ders notunun fotoğrafını çek. Sesli okunsun, sade bir dille açıklansın ya da 10 dilden birine çevrilsin.",
    lede:
      "Basılı bir sayfanın, bir mektubun ya da ders notunun fotoğrafını çek. HeyVera üzerindeki yazıyı okur, sade bir dille açıklar ya da okumadan önce çevirir.",
    sections: [
      {
        h: "Yabancı dilde gelen mektuplar",
        p: ["Almanca resmî bir mektup ya da okuldan gelen İngilizce bir yazı: fotoğrafını çek, ne istediğini Türkçe ve sade bir dille dinle."],
      },
      {
        h: "Kitaplar ve fotokopiler",
        p: ["Bir kitabın birkaç sayfasının ya da bir fotokopinin fotoğrafını çek, başka bir iş yaparken dinle."],
      },
      {
        h: "Yorgun gözler için",
        p: ["Disleksi, az görme ya da yalnızca yorgun gözler varsa dinlemek, küçük yazıyı okumaktan daha kolay olabilir."],
      },
    ],
    steps: [
      ["Fotoğraf çek ya da seç", "Bir ya da birkaç sayfa."],
      ["Nasıl dinleyeceğini seç", "İstediğin dilde Oku, Açıkla ya da Özetle."],
      ["Oynat tuşuna bas", "HeyVera yazıyı tanır ve seslendirir."],
    ],
    faq: [
      ["Kaç sayfa çekebilirim?", "Ücretsiz planda 5 sayfaya, deneme haftasında ve Plus ya da Pro'da 30 sayfaya kadar."],
      ["El yazısını okur mu?", "HeyVera basılı yazı için yapıldı. Okunaklı el yazısını çoğu zaman tanır ama her zaman güvenilir değildir."],
      ["Açıklama, danışmanlığın yerine geçer mi?", "Hayır. Mektubu anlamana yardım eder. Tarihleri ve tutarları mutlaka mektubun aslından kontrol et, önemli konularda ilgili kuruma ya da bir uzmana danış."],
      ["Hangi diller var?", "Türkçe, İngilizce, Almanca, Fransızca, İspanyolca, İtalyanca, Portekizce, Felemenkçe, Lehçe ve Endonezce."],
    ],
    closing: "Çek ve dinle.",
  },
];
