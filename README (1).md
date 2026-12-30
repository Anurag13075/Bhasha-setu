<div align="center">
  <img src="public/pwa-192x192.png" width="64" height="64" alt="Bhasha Setu logo">
  <h1>Bhasha Setu <span>·</span> भाषा सेतु</h1>
  <p><strong>Help children learn in the language they speak at home.</strong></p>
  <p>AI-assisted teaching, translation, and offline lessons for primary classrooms in Jharkhand.</p>
  <p>
    <a href="https://bhasha-setu-blue.vercel.app/"><img src="https://img.shields.io/badge/Open_Bhasha_Setu-%E2%86%97-174D38?style=for-the-badge" alt="Open Bhasha Setu"></a>
  </p>
  <p>
    <a href="#explore-the-app">Explore the app</a>
    &nbsp;·&nbsp;
    <a href="#classroom-languages">Classroom languages</a>
    &nbsp;·&nbsp;
    <a href="#run-locally">Run locally</a>
  </p>
</div>

<img src="src/assets/images/hero_classroom_bridge_1796627754112.jpg" width="100%" alt="A teacher and three children studying a plant lesson together in a village classroom">

<p align="center"><strong>Hindi</strong> · <strong>Ho</strong> · <strong>Mundari</strong> · <strong>Santhali</strong></p>

## Explore the app

A teacher can introduce fractions by sharing a roti, explain the water cycle using familiar monsoon examples, or connect a science lesson to words children already use at home. Bhasha Setu brings those examples into classroom translation, teaching materials, and student practice.

| Workspace | What you can do |
| :--- | :--- |
| **Live Classroom & Translation Studio** | Translate classroom exchanges and use phonetic guides to read unfamiliar words aloud. |
| **AI Tutor & Voice Tutor** | Ask a question by text or voice and get an explanation suited to the learner’s grade. |
| **Content Generator** | Turn a topic into a bilingual worksheet, lesson plan, flashcards, quiz, or story. |
| **Language Studio** | Compare vocabulary across languages and explore native scripts, pronunciations, and classroom examples. |
| **Saved Offline** | Reopen saved materials and starter lessons after the app has cached. Built-in vocabulary and practice quizzes also work offline. |

> **Start with a lesson.** Open the app, choose **Continue as Guest** in the sign-in dialog, and find *Understanding Fractions with Rotis* in **Saved Offline**. The hosted preview lets you explore built-in materials. AI tools require an internet connection and a Groq API key configured on the server.

## Classroom languages

| Language | Text and speech in the classroom |
| :--- | :--- |
| **Hindi** · हिन्दी | AI-assisted translation, browser speech input, and Groq voice playback. |
| **Ho** · हो | AI-assisted text translation, vocabulary, and phonetic guides. |
| **Mundari** · मुंडारी | AI-assisted text translation, vocabulary, and phonetic guides. |
| **Santhali** · ᱥᱟᱱᱛᱟᱲᱤ | AI-assisted text translation and phonetic guides, with Ol Chiki vocabulary examples. |

Ho, Mundari, and Santhali classroom tools focus on text and phonetic guides. Ask a fluent speaker to review AI-generated wording and dialect-sensitive phrases before using them in class.

## Run locally

Use **Node.js 24 LTS** and **Bun**. Get a [Groq API key](https://console.groq.com/keys) to enable text, translation, tutoring, and voice features.

```bash
git clone https://github.com/Anurag13075/Bhasha-setu.git
cd Bhasha-setu
bun install --frozen-lockfile
```

Create a `.env` file in the project root using [`.env.example`](.env.example) as a reference. For AI features, set the following server-side variable.

```dotenv
GROQ_API_KEY=your_groq_api_key_here
```

```bash
bun run dev
```

Open [localhost:3000](http://localhost:3000). The [health endpoint](http://localhost:3000/api/health) reports whether the server sees your key. Guest access to built-in materials works without a key.

<details>
<summary><strong>Stack, project structure, and deployment</strong></summary>

The frontend uses **React, TypeScript, Vite, Tailwind CSS, and Motion**. The installable PWA caches the app and stores saved materials in the current browser. **Express** handles accounts and talks to **Groq** on the server for text generation, speech transcription, and speech synthesis.

| Path | Contains |
| :--- | :--- |
| [`src/components/`](src/components/) | Teaching, learning, and translation workspaces. |
| [`src/data/languages.ts`](src/data/languages.ts) | Vocabulary, starter lessons, and practice questions. |
| [`src/services/api.ts`](src/services/api.ts) | Frontend API client. |
| [`server/`](server/) | API routes, authentication, and Groq integrations. |
| [`server.ts`](server.ts) · [`api/index.ts`](api/index.ts) | Standalone Node and Vercel entry points. |

Voice interactions use Groq speech-to-text, chat completions, and text-to-speech over HTTP. The standalone Node server stores local accounts in `.data/users.json`; the Vercel deployment uses a temporary filesystem for accounts.

Run `bun run build` to build the frontend and `bun run lint` to check TypeScript.

</details>

---

<p align="center">
  Built by <a href="https://github.com/Anurag13075">Anurag Sharma</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/Anurag13075/Bhasha-setu/issues">Report a bug or suggest a language correction</a>
</p>
