/**
 * HeyVera home content (same texts as the website's home page): what it does,
 * the three modes, who it is for, how it works, plans and questions.
 * Plans show allowances only; paid plans will be bought in the app (in-app purchase).
 */
import { Linking, Text, TouchableOpacity, View } from 'react-native';
import { useT } from '@/i18n';
import { useTheme } from '@/utils/theme';

export function LogoMark({ size = 40 }: { size?: number }) {
  const { c } = useTheme();
  const u = size / 32;
  const bars = [
    { x: 5, y: 6, h: 20 },
    { x: 10.2, y: 11, h: 15 },
    { x: 15.4, y: 17, h: 9 },
    { x: 20.6, y: 11, h: 15 },
    { x: 25.8, y: 6, h: 20 },
  ];
  return (
    <View style={{ width: size, height: size, borderRadius: 8 * u, backgroundColor: c.accent }}>
      {bars.map((b, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            left: b.x * u,
            top: b.y * u,
            width: 3.4 * u,
            height: b.h * u,
            borderRadius: 1.7 * u,
            backgroundColor: '#0D1322',
          }}
        />
      ))}
    </View>
  );
}

const MODES = [
  ['Read', 'Every word, in the document’s own language. Or translated into yours before it is read.'],
  [
    'Explain',
    'A walk-through in plain language, part by part, with charts and diagrams described. One narrator or two hosts.',
  ],
  ['Abstract', 'The main message, the key points and the numbers that matter, in a briefing of up to five minutes.'],
];

const PEOPLE = [
  ['Commuters and drivers', 'Finish the reading before you reach the office.'],
  ['Students', 'Go through lecture notes and assigned readings on the way to campus, and again before the exam.'],
  ['Managers and professionals', 'Walk into the meeting having heard the report, the board deck or the contract.'],
  ['Consultants and sales teams', 'Brief yourself on a client between two appointments.'],
  ['Researchers', 'Work through papers while you walk, run or cook.'],
  ['Language learners', 'Hear a text in the language you are learning, or have it translated.'],
  ['Anyone who reads better by ear', 'With dyslexia, low vision or tired eyes, listening can be easier than reading a screen.'],
];

const STEPS = [
  ['Add a file, a photo or a link', 'PDF, Word, PowerPoint, text files, photos of printed pages, web articles and shared Google Docs.'],
  ['Choose how to listen', 'Read, Explain or Abstract, the language, and only the pages you need.'],
  ['Press play', 'The first part starts in moments; the rest is prepared while you listen.'],
];

const PLANS = [
  ['Trial week', 'For 7 days after you sign up', ['3 hours of new audio', 'Every mode, including the two-host podcast', 'Download the text as a Word file', 'Photos and scanned PDFs up to 30 pages']],
  ['Free', 'After the trial week', ['30 minutes of new audio a month', 'Read, Explain and Abstract with one narrator', 'Photos and scanned PDFs up to 5 pages']],
  ['Plus', 'Monthly or yearly subscription in the app', ['8 hours of new audio a month', 'Two-host podcast', 'Download the text as a Word file', 'Photos and scanned PDFs up to 30 pages']],
  ['Pro', 'Monthly or yearly subscription in the app', ['25 hours of new audio a month', 'Everything in Plus']],
] as const;

const FAQ = [
  [
    'Who can see my documents?',
    'Only you. Documents are processed by our AI provider to write and voice the narration and are never shared. You can delete a document, or your whole account with everything in it, at any time.',
  ],
  [
    'Which languages does HeyVera speak?',
    'English, Turkish, German, French, Spanish, Italian, Portuguese, Dutch, Polish and Indonesian. HeyVera detects the language of the document and can narrate it in any of the others.',
  ],
  [
    'What about charts, images and scanned pages?',
    'Charts, diagrams and photos are described aloud if you want them. Scanned PDFs and photos of printed pages are read too: take a picture of a page and listen to it.',
  ],
  [
    'Is HeyVera free?',
    'Every account starts with a free trial week with 3 hours of audio. After that you keep 30 free minutes of new audio every month. Listening again to audio you already made is always free.',
  ],
  ['How large can a document be?', 'Up to 25 MB per file.'],
];

export function Hero({ children }: { children?: React.ReactNode }) {
  const { t } = useT();
  const { c } = useTheme();
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <LogoMark size={36} />
        <Text style={{ color: c.text, fontSize: 24, fontWeight: '800' }}>HeyVera</Text>
      </View>
      <Text style={{ color: c.text, fontSize: 34, fontWeight: '800', lineHeight: 40, marginTop: 8 }}>
        {t('Documents you can listen to.')}
      </Text>
      <Text style={{ color: c.muted, fontSize: 16, lineHeight: 23 }}>
        {t(
          'HeyVera reads your PDFs, slide decks, Word files and web articles out loud. Word for word, explained in plain language, or summed up in five minutes. For the commute, the drive and every hour away from a screen.'
        )}
      </Text>
      {children}
    </View>
  );
}

function Heading({ children }: { children: string }) {
  const { c } = useTheme();
  return <Text style={{ color: c.text, fontSize: 22, fontWeight: '800', marginTop: 18 }}>{children}</Text>;
}

export function AboutSections() {
  const { t } = useT();
  const { c } = useTheme();
  const card = { backgroundColor: c.card, borderRadius: 16, padding: 16, gap: 4 } as const;
  const title = { color: c.text, fontSize: 16, fontWeight: '700' } as const;
  const body = { color: c.muted, fontSize: 14, lineHeight: 20 } as const;
  return (
    <View style={{ gap: 12 }}>
      <Heading>{t('Three ways to listen')}</Heading>
      {MODES.map(([name, text]) => (
        <View key={name} style={{ ...card, borderLeftWidth: 4, borderLeftColor: c.accent }}>
          <Text style={title}>{t(name)}</Text>
          <Text style={body}>{t(text)}</Text>
        </View>
      ))}

      <Heading>{t('How it works')}</Heading>
      {STEPS.map(([name, text], i) => (
        <View key={name} style={{ flexDirection: 'row', gap: 12 }}>
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: 15,
              backgroundColor: c.accentSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: c.accentText, fontWeight: '800' }}>{i + 1}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={title}>{t(name)}</Text>
            <Text style={body}>{t(text)}</Text>
          </View>
        </View>
      ))}

      <Heading>{t('Who it is for')}</Heading>
      <View style={{ ...card, gap: 12 }}>
        {PEOPLE.map(([name, text]) => (
          <View key={name}>
            <Text style={title}>{t(name)}</Text>
            <Text style={body}>{t(text)}</Text>
          </View>
        ))}
      </View>

      <Heading>{t('Plans')}</Heading>
      {PLANS.map(([name, note, points]) => (
        <View key={name} style={card}>
          <Text style={{ ...title, fontSize: 18 }}>{t(name)}</Text>
          <Text style={{ color: c.accentText, fontSize: 13, fontWeight: '600', marginBottom: 4 }}>{t(note)}</Text>
          {points.map((p) => (
            <Text key={p} style={body}>
              • {t(p)}
            </Text>
          ))}
        </View>
      ))}

      <Heading>{t('Questions')}</Heading>
      {FAQ.map(([q, a]) => (
        <View key={q} style={card}>
          <Text style={title}>{t(q)}</Text>
          <Text style={body}>{t(a)}</Text>
        </View>
      ))}

      <View style={{ flexDirection: 'row', gap: 18, justifyContent: 'center', marginTop: 16 }}>
        <TouchableOpacity onPress={() => void Linking.openURL('https://heyvera.live/privacy')}>
          <Text style={{ color: c.muted, fontSize: 13, textDecorationLine: 'underline' }}>{t('Privacy')}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => void Linking.openURL('mailto:info@heyvera.live')}>
          <Text style={{ color: c.muted, fontSize: 13, textDecorationLine: 'underline' }}>info@heyvera.live</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
