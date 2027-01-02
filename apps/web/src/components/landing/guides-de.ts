// The guides in German ("du", like the rest of the site). `en` is the same page in English.
// German first thoughts, not a word-for-word copy: the titles use what people search for.
import type { Guide } from "./guides";

export const GUIDES_DE: Guide[] = [
  {
    slug: "pdf-vorlesen-lassen",
    en: "pdf-to-audio",
    title: "PDF vorlesen lassen: jedes PDF anhören",
    h1: "Lass dir dein PDF vorlesen.",
    description:
      "PDF hochladen und anhören: Wort für Wort, einfach erklärt oder in fünf Minuten zusammengefasst. Auch gescannte PDFs und Diagramme, in 10 Sprachen.",
    lede:
      "Lade ein PDF hoch und drück auf Play. HeyVera liest es Wort für Wort vor, erklärt es in einfacher Sprache oder fasst es kurz zusammen. Du wählst nur die Seiten, die du brauchst.",
    sections: [
      {
        h: "Mehr als eine Stimme, die Zeilen abliest",
        p: [
          "Viele Vorleseprogramme lesen Zeile für Zeile, mitsamt Seitenzahlen, Fußnoten und Tabellenresten. HeyVera erkennt zuerst den Aufbau des Dokuments und liest es dann in Teilen vor, zwischen denen du springen kannst.",
          "Diagramme, Grafiken und Fotos kann HeyVera beschreiben. So verstehst du auch einen Bericht voller Abbildungen, wenn du ihn nur hörst.",
        ],
      },
      {
        h: "Nur die Seiten, die du brauchst",
        p: ["Wähle vor dem Start einen Bereich, zum Beispiel die Seiten 12 bis 18 eines Berichts mit 80 Seiten. HeyVera liest genau diese Seiten vor."],
      },
      {
        h: "Gescannte PDFs funktionieren auch",
        p: ["Gescannte Verträge, alte Kopien und fotografierte Seiten liest HeyVera mit Texterkennung. Das PDF braucht keinen markierbaren Text."],
      },
      {
        h: "Die Seite beim Hören mitlesen",
        p: ["Bei PDFs und Fotos siehst du auf dem Bildschirm die Seite, die gerade vorgelesen wird. Zieh den Balken zu der Stelle, die du suchst."],
      },
    ],
    steps: [
      ["PDF hochladen", "Dateien bis 25 MB, auch gescannte PDFs."],
      ["Auswählen, wie du hören willst", "Vorlesen, Erklären oder Zusammenfassen, dazu die Sprache und die Seiten."],
      ["Auf Play drücken", "Der erste Teil startet nach kurzer Zeit. Der Rest entsteht, während du hörst."],
    ],
    faq: [
      [
        "Kann ich mir ein PDF kostenlos vorlesen lassen?",
        "Ja. Jedes Konto startet mit einer kostenlosen Testwoche und 3 Stunden neuem Audio. Danach behältst du jeden Monat 30 kostenlose Minuten. Fertige Audios noch einmal zu hören ist immer kostenlos.",
      ],
      [
        "Geht das auch auf dem iPhone?",
        "Ja. HeyVera gibt es als App für das iPhone und im Browser. In der App kannst du Audios speichern und ohne Internet hören.",
      ],
      [
        "Kann HeyVera ein PDF in einer anderen Sprache vorlesen?",
        "Ja. HeyVera spricht Deutsch, Englisch, Türkisch, Französisch, Spanisch, Italienisch, Portugiesisch, Niederländisch, Polnisch und Indonesisch und kann ein Dokument vor dem Vorlesen in jede dieser Sprachen übersetzen.",
      ],
      [
        "Wer kann mein PDF sehen?",
        "Nur du. Unser KI-Anbieter verarbeitet die Dokumente, um den Text zu schreiben und zu vertonen. Sie werden nie weitergegeben. Du kannst ein Dokument oder dein ganzes Konto jederzeit löschen.",
      ],
    ],
    closing: "Dein nächstes PDF, bereit für unterwegs.",
  },
  {
    slug: "skript-anhoeren",
    en: "listen-to-lecture-notes",
    title: "Skript anhören: Vorlesungsfolien als Audio",
    h1: "Lernen durch Zuhören.",
    description:
      "Mach aus Skripten, Folien und Texten für die Uni Audio. Lass sie dir auf dem Weg zum Campus einfach erklären und hör sie vor der Klausur noch einmal.",
    lede:
      "Füge deine Folien, dein Skript oder den Text für diese Woche hinzu. HeyVera erklärt alles Teil für Teil in einfacher Sprache. So lernst du im Bus, beim Sport oder beim Spazierengehen.",
    sections: [
      {
        h: "Folien erklärt statt nur abgelesen",
        p: ["Vorlesungsfolien bestehen meist aus Stichpunkten. Einfach vorgelesen ergeben sie wenig Sinn. Mit „Erklären“ verbindet HeyVera die Stichpunkte zu einem verständlichen Ganzen und beschreibt die Diagramme auf den Folien."],
      },
      {
        h: "Fünf Minuten Wiederholung vor der Klausur",
        p: ["„Zusammenfassen“ gibt dir die Kernaussage und die wichtigsten Punkte und Zahlen in höchstens fünf Minuten. Erstelle eine Zusammenfassung pro Vorlesung und hör sie vor der Klausur nacheinander."],
      },
      {
        h: "Als Podcast mit zwei Stimmen",
        p: ["Du lernst besser mit einem Gespräch? Dann lass zwei Stimmen über den Stoff sprechen, wie in einem Podcast zu deiner Vorlesung. Das geht in der Testwoche und mit Plus oder Pro."],
      },
      {
        h: "Studieren in einer Fremdsprache",
        p: ["Hör einen Text in der Sprache der Vorlesung oder lass ihn vorher in deine Sprache übersetzen. HeyVera spricht 10 Sprachen."],
      },
    ],
    steps: [
      ["Folien oder Skript hinzufügen", "PDF, PowerPoint, Word, ein Foto vom Handout oder ein freigegebenes Google-Dokument."],
      ["Erklären oder Zusammenfassen wählen", "Alles ausführlich oder die Wiederholung in fünf Minuten."],
      ["Überall hören", "Spring zwischen den Teilen und hör sie kostenlos noch einmal."],
    ],
    faq: [
      ["Kann HeyVera PowerPoint-Folien vorlesen?", "Ja. PowerPoint-Dateien und freigegebene Google-Präsentationen funktionieren, ebenso Folien als PDF."],
      ["Kann ich ein gedrucktes Handout fotografieren?", "Ja. Mach ein Foto von der Seite, und HeyVera liest den Text darauf vor."],
      ["Was kostet es für Studierende?", "Der Start ist kostenlos: eine Testwoche mit 3 Stunden Audio, danach jeden Monat 30 kostenlose Minuten. Plus kostet 7,99 € im Monat für 8 Stunden."],
    ],
    closing: "Dein Lesestoff, fertig vor der Vorlesung.",
  },
  {
    slug: "bericht-zusammenfassen",
    en: "report-summary-audio",
    title: "Bericht zusammenfassen und anhören",
    h1: "Hör den Bericht vor dem Meeting.",
    description:
      "Lass dir einen langen Bericht, eine Präsentation oder einen Vertrag in fünf Minuten zusammenfassen oder einfach erklären, und hör dir alles unterwegs an.",
    lede:
      "Ein Bericht mit 40 Seiten, eine Präsentation oder ein Vertrag: HeyVera macht daraus eine Zusammenfassung zum Anhören, mit der Kernaussage und den wichtigen Zahlen in höchstens fünf Minuten.",
    sections: [
      {
        h: "Das Wichtigste in fünf Minuten",
        p: ["„Zusammenfassen“ nennt dir die Kernaussage, die wichtigsten Punkte und die Zahlen, auf die es ankommt."],
      },
      {
        h: "Die Einzelheiten, wenn du sie brauchst",
        p: ["„Erklären“ führt dich Teil für Teil durch das Dokument, in einfacher Sprache und mit beschriebenen Diagrammen. Spring direkt zu dem Abschnitt, der dich interessiert."],
      },
      {
        h: "Nur die Seiten, auf die es ankommt",
        p: ["Wähle einen Seitenbereich, zum Beispiel nur das Kapitel mit den Finanzen, und hör genau diesen Teil."],
      },
      {
        h: "Die Zusammenfassung als Word-Datei",
        p: ["In der Testwoche und mit Plus oder Pro kannst du den Text auch als Word-Datei herunterladen."],
      },
    ],
    steps: [
      ["Dokument hinzufügen", "PDF, Word, PowerPoint oder ein Link zu einem Artikel oder einem freigegebenen Google-Dokument."],
      ["Zusammenfassen oder Erklären wählen", "Kurz und knapp oder ausführlich."],
      ["Zwischen zwei Terminen hören", "Im Auto, in der Bahn oder zu Fuß."],
    ],
    faq: [
      ["Bleibt mein Dokument privat?", "Ja. Nur du kannst deine Dokumente sehen. Unser KI-Anbieter verarbeitet sie, um den Text zu schreiben und zu vertonen. Sie werden nie weitergegeben. Du kannst sie jederzeit löschen."],
      ["Wie lang darf ein Dokument sein?", "Bis zu 25 MB pro Datei. Bei langen Dokumenten wählst du am besten die Seiten, die du brauchst."],
      ["Geht die Zusammenfassung auch in einer anderen Sprache?", "Ja. Du kannst dir zum Beispiel einen englischen Bericht auf Deutsch zusammenfassen lassen. HeyVera spricht 10 Sprachen."],
    ],
    closing: "Geh vorbereitet ins Meeting.",
  },
  {
    slug: "foto-vorlesen-lassen",
    en: "read-printed-page-aloud",
    title: "Text vom Foto vorlesen lassen",
    h1: "Foto machen. Seite anhören.",
    description:
      "Fotografiere einen Brief, eine Buchseite oder ein Handout und lass dir den Text vorlesen, einfach erklären oder in eine von 10 Sprachen übersetzen.",
    lede:
      "Fotografiere eine gedruckte Seite, einen Brief oder ein Handout. HeyVera liest den Text vor, erklärt ihn in einfacher Sprache oder übersetzt ihn vorher.",
    sections: [
      {
        h: "Briefe vom Amt verstehen",
        p: ["Ein Brief vom Amt, von der Versicherung oder von der Schule: Fotografiere ihn und lass ihn dir in einfacher Sprache erklären, auf Deutsch oder in deiner Sprache."],
      },
      {
        h: "Bücher und Handouts",
        p: ["Fotografiere ein paar Seiten aus einem Buch oder ein gedrucktes Handout und hör zu, während du etwas anderes machst."],
      },
      {
        h: "Für müde Augen",
        p: ["Bei Legasthenie, einer Sehschwäche oder einfach müden Augen kann Zuhören leichter sein als kleine Schrift zu lesen."],
      },
    ],
    steps: [
      ["Foto machen oder auswählen", "Eine Seite oder mehrere."],
      ["Auswählen, wie du hören willst", "Vorlesen, Erklären oder Zusammenfassen, in der Sprache deiner Wahl."],
      ["Auf Play drücken", "HeyVera erkennt den Text und liest ihn vor."],
    ],
    faq: [
      ["Wie viele Seiten kann ich fotografieren?", "Bis zu 5 Seiten im kostenlosen Tarif und bis zu 30 in der Testwoche und mit Plus oder Pro."],
      ["Funktioniert es mit Handschrift?", "HeyVera ist für gedruckten Text gemacht. Deutliche Handschrift wird oft erkannt, aber nicht zuverlässig."],
      ["Ersetzt die Erklärung eine Beratung?", "Nein. Sie hilft dir, den Brief zu verstehen. Prüfe Fristen und Beträge immer im Original und frag bei wichtigen Fragen die Behörde oder eine Beratungsstelle."],
      ["Welche Sprachen gibt es?", "Deutsch, Englisch, Türkisch, Französisch, Spanisch, Italienisch, Portugiesisch, Niederländisch, Polnisch und Indonesisch."],
    ],
    closing: "Fotografieren und zuhören.",
  },
];
