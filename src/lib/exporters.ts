import JSZip from 'jszip';
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  PageBreak,
  Paragraph,
  TextRun,
} from 'docx';
import {
  AudioNarration,
  Character,
  Episode,
  PageTranslation,
  Project,
  Season,
  StoryPage,
  getLanguageMeta,
} from '../types';
import { parseFormattedSegments, stripFormattingForTxt } from './storyFormat';

const UTF8_BOM = '\uFEFF';

function safeFileName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, '_');
  return cleaned || 'Poran_Story';
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function triggerDownload(blob: Blob, fileName: string) {
  const bridge = (
    window as unknown as {
      AndroidBridge?: {
        saveBase64File?: (base64: string, mimeType: string, name: string) => void;
      };
    }
  ).AndroidBridge;

  if (bridge?.saveBase64File) {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      bridge.saveBase64File?.(base64, blob.type || 'application/octet-stream', fileName);
    };
    reader.readAsDataURL(blob);
    return;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function getPageTextForLanguage(
  page: StoryPage,
  project: Project,
  language: string,
  translations: PageTranslation[]
): string {
  if (language === project.primaryLanguage) {
    return page.content;
  }
  const match = translations.find((t) => t.pageId === page.id && t.language === language);
  return match ? match.translatedContent : '';
}

export function exportPageTxt(
  project: Project,
  episode: Episode | undefined,
  page: StoryPage,
  language: string,
  text: string
): { fileName: string; sizeBytes: number } {
  const header = [
    `${project.title}`,
    episode ? `${episode.title}` : '',
    `Page ${pad2(page.pageNumber)}${page.title ? `: ${page.title}` : ''} (${language})`,
    '—'.repeat(40),
    '',
    text ? stripFormattingForTxt(text) : '(Empty page)',
    '',
  ]
    .filter((l) => l !== undefined)
    .join('\n');

  const blob = new Blob([UTF8_BOM + header], { type: 'text/plain;charset=utf-8' });
  const fileName = `${safeFileName(project.title)}_${safeFileName(language)}_Page_${pad2(page.pageNumber)}.txt`;
  triggerDownload(blob, fileName);
  return { fileName, sizeBytes: blob.size };
}

export function exportCollectionTxt(
  project: Project,
  seasons: Season[],
  episodes: Episode[],
  pages: StoryPage[],
  translations: PageTranslation[],
  language: string,
  scopeLabel: string
): { fileName: string; sizeBytes: number } {
  const authorLine = [
    project.authorName ? `Author: ${project.authorName}` : '',
    project.authorPhone ? `Phone: ${project.authorPhone}` : '',
    project.authorEmail ? `Email: ${project.authorEmail}` : '',
  ]
    .filter(Boolean)
    .join(' | ');
  const lines: string[] = [
    `PORAN STORY AI — ${project.title}`,
    `Scope: ${scopeLabel} | Language: ${language}`,
    `Genre: ${project.genre}`,
    authorLine,
    '',
    project.synopsis ? `Synopsis: ${project.synopsis}` : '',
    '='.repeat(50),
    '',
  ].filter((l, i) => !(i === 3 && !authorLine));

  for (const season of seasons) {
    const sEpisodes = episodes.filter((e) => e.seasonId === season.id).sort((a, b) => a.order - b.order);
    if (!sEpisodes.length) continue;
    lines.push(`\n# ${season.title}\n`);
    for (const ep of sEpisodes) {
      const epPages = pages.filter((p) => p.episodeId === ep.id).sort((a, b) => a.pageNumber - b.pageNumber);
      if (!epPages.length) continue;
      lines.push(`\n## ${ep.title}\n`);
      for (const page of epPages) {
        const text = getPageTextForLanguage(page, project, language, translations);
        if (!text && language !== project.primaryLanguage) continue;
        lines.push(`--- Page ${pad2(page.pageNumber)}${page.title ? `: ${page.title}` : ''} ---`);
        lines.push(text ? stripFormattingForTxt(text) : '(Empty page)');
        lines.push('');
      }
    }
  }

  const content = UTF8_BOM + lines.join('\n');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const fileName = `${safeFileName(project.title)}_${safeFileName(scopeLabel)}_${safeFileName(language)}.txt`;
  triggerDownload(blob, fileName);
  return { fileName, sizeBytes: blob.size };
}

export async function exportProjectDocx(
  project: Project,
  characters: Character[],
  seasons: Season[],
  episodes: Episode[],
  pages: StoryPage[],
  translations: PageTranslation[],
  languages: string[]
): Promise<{ fileName: string; sizeBytes: number }> {
  const children: Paragraph[] = [
    new Paragraph({
      text: project.title,
      heading: HeadingLevel.TITLE,
      spacing: { after: 180 },
    }),
    new Paragraph({
      children: [
        new TextRun({ text: `${project.genre} · Primary Language: ${project.primaryLanguage}`, italics: true, color: '666666' }),
      ],
      spacing: { after: project.authorName || project.authorPhone || project.authorEmail ? 80 : 200 },
    }),
  ];

  const docxAuthorMeta = [
    project.authorName ? `Author: ${project.authorName}` : '',
    project.authorPhone ? `Phone: ${project.authorPhone}` : '',
    project.authorEmail ? `Email: ${project.authorEmail}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  if (docxAuthorMeta) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: docxAuthorMeta, bold: true, color: '333333' })],
        spacing: { after: 200 },
      })
    );
  }

  if (project.synopsis) {
    children.push(
      new Paragraph({ text: 'Synopsis', heading: HeadingLevel.HEADING_2, spacing: { before: 120, after: 80 } }),
      new Paragraph({ text: project.synopsis, spacing: { after: 160 } })
    );
  }

  if (project.worldSetting) {
    children.push(
      new Paragraph({ text: 'World Setting', heading: HeadingLevel.HEADING_2, spacing: { before: 120, after: 80 } }),
      new Paragraph({ text: project.worldSetting, spacing: { after: 200 } })
    );
  }

  if (characters.length) {
    children.push(new Paragraph({ text: 'Characters', heading: HeadingLevel.HEADING_1, spacing: { before: 200, after: 100 } }));
    for (const c of characters) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: `${c.name}`, bold: true, size: 24 }),
            new TextRun({ text: c.role ? ` — ${c.role}` : '', italics: true, color: '666666' }),
          ],
          spacing: { before: 120, after: 40 },
        }),
        new Paragraph({
          text: [
            c.powers ? `Powers: ${c.powers}` : '',
            c.personality ? `Personality: ${c.personality}` : '',
            c.background ? `Background: ${c.background}` : '',
          ]
            .filter(Boolean)
            .join(' | '),
          spacing: { after: 80 },
        })
      );
    }
  }

  for (const lang of languages) {
    const langMeta = getLanguageMeta(lang);
    const isRtl = langMeta.dir === 'rtl';
    children.push(
      new Paragraph({ children: [new PageBreak()] }),
      new Paragraph({
        text: `${project.title} — ${langMeta.name} (${langMeta.nativeName})`,
        heading: HeadingLevel.HEADING_1,
        spacing: { after: 180 },
      })
    );

    for (const season of seasons) {
      const sEps = episodes.filter((e) => e.seasonId === season.id).sort((a, b) => a.order - b.order);
      if (!sEps.length) continue;
      children.push(
        new Paragraph({ text: season.title, heading: HeadingLevel.HEADING_2, spacing: { before: 200, after: 100 } })
      );
      for (const ep of sEps) {
        const epPages = pages.filter((p) => p.episodeId === ep.id).sort((a, b) => a.pageNumber - b.pageNumber);
        if (!epPages.length) continue;
        children.push(
          new Paragraph({ text: ep.title, heading: HeadingLevel.HEADING_3, spacing: { before: 160, after: 80 } })
        );
        for (const page of epPages) {
          const text = getPageTextForLanguage(page, project, lang, translations);
          if (!text && lang !== project.primaryLanguage) continue;
          children.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: `Page ${pad2(page.pageNumber)}${page.title ? `: ${page.title}` : ''}`,
                  bold: true,
                  color: 'D61F3C',
                }),
              ],
              spacing: { before: 120, after: 60 },
            })
          );
          const charNames = characters.map((c) => c.name);
          const paras = (text || '(Empty page)').split(/\n+/);
          for (const para of paras) {
            const segments = parseFormattedSegments(para, charNames);
            const runs =
              segments.length > 0
                ? segments.map((seg) => {
                    if (seg.kind === 'badge') {
                      return new TextRun({
                        text: `【${seg.text}】`,
                        bold: true,
                        color: 'D61F3C',
                      });
                    }
                    if (seg.kind === 'speaker') {
                      return new TextRun({
                        text: seg.text,
                        bold: true,
                        color: 'D61F3C',
                      });
                    }
                    if (seg.kind === 'bold') {
                      return new TextRun({
                        text: seg.text,
                        bold: true,
                        color: '111111',
                      });
                    }
                    return new TextRun({ text: seg.text });
                  })
                : [new TextRun({ text: para })];

            children.push(
              new Paragraph({
                children: runs,
                bidirectional: isRtl,
                alignment: isRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
                spacing: { after: 100 },
              })
            );
          }
        }
      }
    }
  }

  const doc = new Document({
    creator: 'PORAN STORY AI — Poran Studio',
    title: project.title,
    description: project.synopsis,
    sections: [{ children }],
  });

  const blob = await Packer.toBlob(doc);
  const fileName = `${safeFileName(project.title)}_${languages.length > 1 ? 'Multilingual' : safeFileName(languages[0])}.docx`;
  triggerDownload(blob, fileName);
  return { fileName, sizeBytes: blob.size };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportPrintablePdf(
  project: Project,
  characters: Character[],
  seasons: Season[],
  episodes: Episode[],
  pages: StoryPage[],
  translations: PageTranslation[],
  languages: string[]
): { fileName: string; sizeBytes: number } {
  const sectionsHtml: string[] = [];

  for (const lang of languages) {
    const meta = getLanguageMeta(lang);
    const dir = meta.dir;
    const seasonBlocks = seasons
      .map((season) => {
        const sEps = episodes.filter((e) => e.seasonId === season.id).sort((a, b) => a.order - b.order);
        const epHtml = sEps
          .map((ep) => {
            const epPages = pages.filter((p) => p.episodeId === ep.id).sort((a, b) => a.pageNumber - b.pageNumber);
            const pageHtml = epPages
              .map((page) => {
                const text = getPageTextForLanguage(page, project, lang, translations);
                if (!text && lang !== project.primaryLanguage) return '';
                const charNames = characters.map((c) => c.name);
                const paragraphs = (text || '(Empty page)')
                  .split(/\n+/)
                  .map((p) => {
                    const formatted = parseFormattedSegments(p, charNames)
                      .map((seg) => {
                        if (seg.kind === 'badge') {
                          return `<span class="char-badge">${escapeHtml(seg.text)}</span>`;
                        }
                        if (seg.kind === 'speaker') {
                          return `<strong class="char-speaker">${escapeHtml(seg.text)}</strong>`;
                        }
                        if (seg.kind === 'bold') {
                          return `<strong class="char-bold">${escapeHtml(seg.text)}</strong>`;
                        }
                        return escapeHtml(seg.text);
                      })
                      .join('');
                    return `<p>${formatted}</p>`;
                  })
                  .join('');
                return `<div class="page-block"><h4>Page ${pad2(page.pageNumber)}${page.title ? ` — ${escapeHtml(page.title)}` : ''}</h4>${paragraphs}</div>`;
              })
              .filter(Boolean)
              .join('');
            return pageHtml ? `<div class="ep-block"><h3>${escapeHtml(ep.title)}</h3>${pageHtml}</div>` : '';
          })
          .filter(Boolean)
          .join('');
        return epHtml ? `<div class="season-block"><h2>${escapeHtml(season.title)}</h2>${epHtml}</div>` : '';
      })
      .filter(Boolean)
      .join('');

    sectionsHtml.push(
      `<section dir="${dir}" class="lang-section">
        <div class="lang-header">${escapeHtml(meta.name)} (${escapeHtml(meta.nativeName)})</div>
        ${seasonBlocks || '<p class="muted">No translated content for this language yet.</p>'}
      </section>`
    );
  }

  const charsHtml = characters.length
    ? `<section class="chars-section"><h2>Characters</h2>${characters
        .map(
          (c) =>
            `<div class="char-row"><strong>${escapeHtml(c.name)}</strong>${
              c.role ? ` <span class="muted">· ${escapeHtml(c.role)}</span>` : ''
            }<div class="char-desc">${escapeHtml(
              [c.powers, c.personality, c.background].filter(Boolean).join(' — ')
            )}</div></div>`
        )
        .join('')}</section>`
    : '';

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(project.title)} — PORAN STORY AI</title>
  <link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700&family=Hind+Siliguri:wght@400;600;700&family=Noto+Sans+JP:wght@400;600&family=Manrope:wght@400;600;700&display=swap" rel="stylesheet">
  <style>
    @page { margin: 18mm; }
    body { font-family: "Hind Siliguri", "Noto Sans JP", "Manrope", system-ui, sans-serif; color: #111; line-height: 1.75; margin: 0; padding: 0; }
    .cover { padding: 36px 0 28px; border-bottom: 2px solid #ff2d46; margin-bottom: 24px; }
    .brand { font-family: "Barlow Condensed", sans-serif; letter-spacing: 0.08em; color: #ff2d46; font-size: 13px; text-transform: uppercase; }
    h1 { font-family: "Barlow Condensed", "Hind Siliguri", sans-serif; font-size: 40px; margin: 6px 0; line-height: 1.1; }
    .meta { color: #555; font-size: 13px; }
    .lang-section { page-break-before: always; }
    .lang-section:first-of-type { page-break-before: auto; }
    .lang-header { font-size: 12px; text-transform: uppercase; letter-spacing: 0.1em; color: #ff2d46; border-bottom: 1px solid #ddd; padding-bottom: 6px; margin-bottom: 18px; }
    h2 { font-size: 22px; margin: 20px 0 10px; border-bottom: 1px solid #eee; padding-bottom: 4px; }
    h3 { font-size: 17px; margin: 16px 0 8px; color: #222; }
    h4 { font-size: 13px; color: #d61f3c; margin: 14px 0 6px; font-weight: 700; }
    p { margin: 0 0 10px; font-size: 14px; }
    .char-bold { font-weight: 800; color: #111; }
    .char-speaker { font-weight: 800; color: #d61f3c; font-size: 15px; }
    .char-badge { display: inline-block; font-weight: 800; color: #d61f3c; background: #fff0f2; border: 1px solid #f7b8c2; border-radius: 6px; padding: 0 6px; margin-right: 4px; }
    .char-row { margin-bottom: 10px; padding-bottom: 8px; border-bottom: 1px solid #f0f0f0; }
    .char-desc { font-size: 13px; color: #333; margin-top: 2px; }
    .muted { color: #666; }
  </style>
</head>
<body>
  <div class="cover">
    <div class="brand">PORAN STORY AI · Poran Studio</div>
    <h1>${escapeHtml(project.title)}</h1>
    <div class="meta">${escapeHtml(project.genre)} · Primary Language: ${escapeHtml(project.primaryLanguage)} · Generated ${new Date().toLocaleDateString()}</div>
    ${
      project.authorName || project.authorPhone || project.authorEmail
        ? `<div class="meta" style="margin-top:6px;font-weight:600;color:#222">${escapeHtml(
            [
              project.authorName ? `Author: ${project.authorName}` : '',
              project.authorPhone ? `Phone: ${project.authorPhone}` : '',
              project.authorEmail ? `Email: ${project.authorEmail}` : '',
            ]
              .filter(Boolean)
              .join(' · ')
          )}</div>`
        : ''
    }
    ${project.synopsis ? `<p style="margin-top:14px">${escapeHtml(project.synopsis)}</p>` : ''}
  </div>
  ${charsHtml}
  ${sectionsHtml.join('')}
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => document.body.removeChild(iframe), 2000);
    }, 650);
  }

  const fileName = `${safeFileName(project.title)}_Printable.pdf`;
  return { fileName, sizeBytes: new Blob([html]).size };
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function exportProjectZip(
  project: Project,
  characters: Character[],
  seasons: Season[],
  episodes: Episode[],
  pages: StoryPage[],
  translations: PageTranslation[],
  audioList: AudioNarration[],
  languages: string[]
): Promise<{ fileName: string; sizeBytes: number }> {
  const zip = new JSZip();
  const rootFolder = zip.folder(safeFileName(project.title))!;

  // Characters Bible
  const charLines = characters.map((c, idx) =>
    [
      `${idx + 1}. ${c.name}${c.altNames ? ` (${c.altNames})` : ''}`,
      `Role: ${c.role} | Age: ${c.age || 'N/A'} | Gender: ${c.gender || 'N/A'}`,
      c.appearance ? `Appearance: ${c.appearance}` : '',
      c.personality ? `Personality: ${c.personality}` : '',
      c.powers ? `Powers: ${c.powers}` : '',
      c.background ? `Background: ${c.background}` : '',
      c.relationships ? `Relationships: ${c.relationships}` : '',
      '',
    ]
      .filter(Boolean)
      .join('\n')
  );
  rootFolder.file(
    'Project_Summary.txt',
    UTF8_BOM +
      [
        `Project: ${project.title}`,
        `Genre: ${project.genre}`,
        project.authorName ? `Author: ${project.authorName}` : '',
        project.authorPhone ? `Phone: ${project.authorPhone}` : '',
        project.authorEmail ? `Email: ${project.authorEmail}` : '',
        `Primary Language: ${project.primaryLanguage}`,
        `Exported: ${new Date().toISOString()}`,
        `Languages Included: ${languages.join(', ')}`,
        '',
        `Synopsis:\n${project.synopsis}`,
        '',
        `World Setting:\n${project.worldSetting}`,
      ]
        .filter((line) => line !== undefined)
        .join('\n')
  );
  rootFolder.file('Characters.txt', UTF8_BOM + (charLines.join('\n') || 'No characters yet.'));

  const multiSeason = seasons.length > 1;
  for (const lang of languages) {
    const meta = getLanguageMeta(lang);
    const langFolder = rootFolder.folder(meta.folderName)!;
    for (const season of seasons) {
      const sEps = episodes.filter((e) => e.seasonId === season.id).sort((a, b) => a.order - b.order);
      if (!sEps.length) continue;
      const baseFolder = multiSeason
        ? langFolder.folder(`Season_${pad2(season.order)}_${safeFileName(season.title)}`)!
        : langFolder;
      for (const ep of sEps) {
        const epPages = pages.filter((p) => p.episodeId === ep.id).sort((a, b) => a.pageNumber - b.pageNumber);
        const epFolder = baseFolder.folder(`Episode_${pad2(ep.order)}`)!;
        for (const page of epPages) {
          const text = getPageTextForLanguage(page, project, lang, translations);
          if (!text && lang !== project.primaryLanguage) continue;
          const fileContent =
            UTF8_BOM +
            `${project.title} — ${season.title} — ${ep.title}\nPage ${pad2(page.pageNumber)}${
              page.title ? `: ${page.title}` : ''
            }\n\n${text || '(Empty page)'}\n`;
          epFolder.file(`Page_${pad2(page.pageNumber)}.txt`, fileContent);
        }
      }
    }
  }

  // Include generated audio narrations under Audio/<Language>/
  const projectAudio = audioList.filter((a) => a.projectId === project.id);
  if (projectAudio.length > 0) {
    const audioRoot = rootFolder.folder('Audio')!;
    for (const item of projectAudio) {
      const meta = getLanguageMeta(item.language);
      const ext = item.mimeType.includes('mpeg') || item.mimeType.includes('mp3') ? 'mp3' : 'wav';
      const page = pages.find((p) => p.id === item.pageId);
      const ep = episodes.find((e) => e.id === item.episodeId);
      const audioName = `${ep ? `Episode_${pad2(ep.order)}_` : ''}Page_${pad2(page?.pageNumber || 1)}_${safeFileName(item.voice)}.${ext}`;
      audioRoot.folder(meta.folderName)!.file(audioName, base64ToUint8Array(item.audioBase64));
    }
  }

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const fileName = `${safeFileName(project.title)}.zip`;
  triggerDownload(blob, fileName);
  return { fileName, sizeBytes: blob.size };
}

export async function exportAndroidProjectStarter(project?: Project): Promise<{ fileName: string; sizeBytes: number }> {
  const zip = new JSZip();
  const root = zip.folder('PoranStoryAI_Android')!;

  root.file(
    'settings.gradle.kts',
    `pluginManagement {
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories { google(); mavenCentral() }
}
rootProject.name = "PoranStoryAI"
include(":app")
`
  );

  root.file(
    'build.gradle.kts',
    `plugins {
    id("com.android.application") version "8.7.2" apply false
    id("org.jetbrains.kotlin.android") version "2.0.21" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.0.21" apply false
    id("com.google.devtools.ksp") version "2.0.21-1.0.27" apply false
}
`
  );

  const app = root.folder('app')!;
  app.file(
    'build.gradle.kts',
    `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("com.google.devtools.ksp")
}

android {
    namespace = "com.poran.storyai"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.poran.storyai"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }
    buildFeatures { compose = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.11.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.navigation:navigation-compose:2.8.4")
    implementation("androidx.room:room-runtime:2.6.1")
    implementation("androidx.room:room-ktx:2.6.1")
    ksp("androidx.room:room-compiler:2.6.1")
    implementation("androidx.work:work-runtime-ktx:2.10.0")
}
`
  );

  const main = app.folder('src/main')!;
  main.file(
    'AndroidManifest.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <application
        android:allowBackup="true"
        android:label="PORAN STORY AI"
        android:supportsRtl="true"
        android:theme="@android:style/Theme.Material.NoActionBar">
        <activity
            android:name=".MainActivity"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`
  );

  const pkg = main.folder('java/com/poran/storyai')!;
  pkg.file(
    'MainActivity.kt',
    `package com.poran.storyai

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { PoranStoryApp() }
    }
}

@Composable
fun PoranStoryApp() {
    val obsidian = Color(0xFF0A0A0B)
    val crimson = Color(0xFFFF2D46)
    Surface(modifier = Modifier.fillMaxSize().background(obsidian), color = obsidian) {
        Column(
            modifier = Modifier.fillMaxSize().padding(24.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.Start
        ) {
            Text("PORAN STUDIO", color = crimson, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(6.dp))
            Text("PORAN STORY AI", color = Color.White, fontSize = 32.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(8.dp))
            Text(
                "Active starter project: ${project?.title || 'My Story'}. Open in Android Studio Ladybug+ to expand Room DAOs, SpeechRecognizer, TextToSpeech, and build APKs.",
                color = Color(0xFFB4B4BC),
                fontSize = 15.sp
            )
        }
    }
}
`
  );

  pkg.file(
    'data/StoryEntities.kt',
    `package com.poran.storyai.data

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "projects")
data class ProjectEntity(
    @PrimaryKey val id: String,
    val title: String,
    val genre: String,
    val primaryLanguage: String,
    val synopsis: String,
    val worldSetting: String,
    val createdAt: Long,
    val updatedAt: Long
)

@Entity(tableName = "characters")
data class CharacterEntity(
    @PrimaryKey val id: String,
    val projectId: String,
    val name: String,
    val altNames: String,
    val role: String,
    val powers: String,
    val background: String
)

@Entity(tableName = "pages")
data class PageEntity(
    @PrimaryKey val id: String,
    val projectId: String,
    val seasonId: String,
    val episodeId: String,
    val pageNumber: Int,
    val title: String,
    val content: String,
    val updatedAt: Long
)
`
  );

  root.folder('.github/workflows')!.file(
    'android-build.yml',
    `name: Android CI Build
on: [push, workflow_dispatch]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 17
      - name: Set up Android SDK
        uses: android-actions/setup-android@v4
        with:
          packages: 'platform-tools'
      - name: Install Android SDK 35
        run: |
          yes | sdkmanager --licenses > /dev/null || true
          sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.0"
      - name: Build Debug APK
        run: ./gradlew assembleDebug
`
  );

  root.file(
    'README.md',
    `# PORAN STORY AI — Android Project Starter (com.poran.storyai)

Developer: Md Saiful Islam Poran · Studio: Poran Studio

Open this folder in Android Studio to compile debug/release APKs and AAB bundles.
Includes Gradle Kotlin DSL, Compose Material 3 theme, Room entity starter schema, AndroidManifest permissions (Internet + Record Audio), and GitHub Actions CI workflow.
`
  );

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const fileName = 'PoranStoryAI_Android_Starter.zip';
  triggerDownload(blob, fileName);
  return { fileName, sizeBytes: blob.size };
}

export async function shareText(title: string, text: string): Promise<'shared' | 'copied'> {
  const bridge = (
    window as unknown as {
      AndroidBridge?: {
        shareText?: (title: string, body: string) => void;
      };
    }
  ).AndroidBridge;

  if (bridge?.shareText) {
    try {
      bridge.shareText(title, text);
      return 'shared';
    } catch {
      // Fall through to browser share / clipboard
    }
  }

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch {
      // Fall back to clipboard if user cancels or platform blocks share
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    document.body.removeChild(area);
    return 'copied';
  }
}
