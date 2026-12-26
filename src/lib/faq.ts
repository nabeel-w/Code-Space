import { LANGUAGES } from "./languages";
import { TEMPLATES } from "./templates";

const list = (items: readonly { label: string }[]) =>
  new Intl.ListFormat("en").format(items.map(({ label }) => label));

/**
 * Shown on the home page, and repeated in its structured data and in llms.txt.
 * Each answer has to make sense on its own, because it can be quoted without the question.
 */
export const FAQ = [
  {
    question: "What is Code-Space?",
    answer:
      "Code-Space is a website for writing and running code in the browser. Every run, live preview and terminal gets its own microVM, a small virtual machine that is deleted afterwards. The source code is public on GitHub.",
  },
  {
    question: "Which languages and frameworks can I run?",
    answer: `Code-Space runs ${LANGUAGES.length} languages: ${list(LANGUAGES)}. It also runs frontend projects with a live preview, made with ${list(TEMPLATES)}.`,
  },
  {
    question: "Is it safe to run code I do not trust?",
    answer:
      "Code-Space is built for that. Code never runs on your computer or on the web server, but in a separate Firecracker microVM without a network connection. Inside it, the code runs without privileges and only sees its own folder. No sandbox is perfect, so do not put real secrets in one.",
  },
  {
    question: "Is Code-Space free?",
    answer:
      "Yes. You need an account, and you get 50 credits a day. Running a program costs 1 credit, opening a terminal costs 5, and starting a live preview costs 10.",
  },
  {
    question: "What are the limits of a run?",
    answer:
      "A program can run for 10 seconds and print 64 KB. A live preview runs for up to 10 minutes, and a terminal for up to 20.",
  },
  {
    question: "Can I install packages or call an API?",
    answer:
      "No. Sandboxes on Code-Space have no network connection, so npm, pip and similar tools cannot download anything, and programs cannot call other servers. The standard library of every language is available.",
  },
  {
    question: "Who can read my code?",
    answer:
      "Only you can open code that you save on Code-Space. It is encrypted before it is stored in the database, and so are your environment variables. Whether a run succeeded is recorded, but never its code or output. If you ask the coding agent something, the open code and its last output are sent to OpenAI.",
  },
];
