import type { Metadata } from "next";
import Link from "next/link";
import { Contact, POLICY_DATE, Prose } from "@/components/site/prose";

export const metadata: Metadata = {
  title: "Privacy policy",
  description:
    "What Code-Space stores about you, why, for how long, who processes it, and how to delete it.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <Prose title="Privacy policy" updated={POLICY_DATE}>
      <p>
        Code-Space lets you write code in the browser and run it in a sandbox. It has no
        advertising, and does not follow you across other sites. It counts page views without
        cookies, as described below. Your data is not sold, and Code-Space does not train AI models
        with it. If you use the coding agent, what you send it goes to OpenAI, as described below.
      </p>

      <h2>What is stored, and why</h2>
      <ul>
        <li>
          <strong>Your account:</strong> name, email address, and a scrambled (hashed) form of your
          password if you set one. This is how you sign in.
        </li>
        <li>
          <strong>Sessions:</strong> the IP address and browser of each device you are signed in on,
          and when it was last used. You can see and end them in your settings.
        </li>
        <li>
          <strong>Code and environment variables that you save.</strong> Both are encrypted before
          they are stored. Titles and variable names are not. The server decrypts them to show them
          to you and to run them.
        </li>
        <li>
          <strong>A record of each run:</strong> its language, time, result, how much computing it
          used, and which warnings the security check gave. This is for your activity page, the
          daily limits, and stopping abuse. The code, its input and its output are not recorded.
        </li>
        <li>
          <strong>Request counts by IP address,</strong> for a few hours, to slow down password
          guessing.
        </li>
      </ul>

      <h2>Signing in with Google</h2>
      <p>
        If you choose this, Google tells Code-Space your name, your email address, whether that
        address is verified, and an ID for your account. They are only used to create your account
        and sign you in. Code-Space asks for nothing else, does not store your picture or any access
        to your Google account, and does not pass this information on, except to the providers below
        that store it.
      </p>
      <p>
        Its use of information received from Google APIs follows the{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy">
          Google API Services User Data Policy
        </a>
        , including the Limited Use requirements. You can remove the connection at any time in your{" "}
        <a href="https://myaccount.google.com/connections">Google account</a>.
      </p>

      <h2>The coding agent</h2>
      <p>
        The agent only works when you send it a message. That message, the code that is open in the
        editor, the output of its last run and the latest messages of the conversation are then sent
        to OpenAI, and so are the results of the tests that the agent runs. Your name, email address
        and saved variables are not sent, unless they are part of that text.
      </p>
      <p>
        This goes through the ChatGPT account of the person who runs Code-Space. OpenAI handles it
        under its own <a href="https://openai.com/policies/privacy-policy/">privacy policy</a>,
        which can include keeping it and using it to improve its models. Do not send the agent
        secrets or personal data. Code-Space does not store the conversation, only that the agent
        was used, when, and how much text it processed.
      </p>

      <h2>Visit statistics</h2>
      <p>
        Vercel Web Analytics counts visits, to show which pages are used. For each page view it
        records the time, the address of the page without anything after a question mark, the site
        that you came from, your approximate location (such as the city), and your type of device,
        browser and operating system. It sets no cookies and is not connected to your account.
      </p>
      <p>
        To count visitors, Vercel derives a code from the request that your browser sends, and
        discards it after 24 hours. Its{" "}
        <a href="https://vercel.com/docs/analytics/privacy-policy">privacy page</a> has the details.
      </p>

      <h2>On your device</h2>
      <p>
        One cookie keeps you signed in, and short-lived ones protect the sign-in with Google. Your
        unsaved work is kept in the browser&apos;s storage until you save it or sign out. All of
        this is needed for the site to work, so there is no cookie banner.
      </p>

      <h2>Who processes it</h2>
      <ul>
        <li>
          <strong>Vercel</strong> hosts the site and the sandboxes, in Frankfurt, Germany. It keeps
          short-lived logs of requests, which include IP addresses, and the visit statistics.
        </li>
        <li>
          <strong>Neon</strong> hosts the database, in Frankfurt, Germany.
        </li>
        <li>
          <strong>Google,</strong> only if you sign in with it.
        </li>
        <li>
          <strong>OpenAI,</strong> only if you use the coding agent.
        </li>
        <li>
          <strong>GitHub,</strong> only if you ask for help there.
        </li>
      </ul>
      <p>
        These are companies from the United States, and may process some data there under their own
        safeguards. Nobody else gets your data, unless the law requires it.
      </p>

      <h2>For how long</h2>
      <ul>
        <li>
          <strong>Your account and what you saved:</strong> until you delete them.
        </li>
        <li>
          <strong>Sessions:</strong> they end after 7 days without use, and are then deleted the
          next time that anyone signs in.
        </li>
        <li>
          <strong>Records of runs:</strong> about a year, which is what your activity page shows.
        </li>
        <li>
          <strong>Visit statistics:</strong> Vercel shows them for a month, and may keep them
          longer. They do not say who you are.
        </li>
        <li>
          <strong>Sandboxes:</strong> deleted when a run ends, or at most 20 minutes after a
          terminal starts.
        </li>
      </ul>

      <h2>Deleting your account</h2>
      <p>
        Use <Link href="/settings">Delete account</Link> in your settings. Your account, saved code,
        variables and sessions are deleted right away. The records of your runs are separated from
        you: what they cost is kept without anything that says who ran them, because all users share
        one allowance. The database provider can keep a restore history for a few days, in which
        deleted data still exists.
      </p>

      <h2>Your rights</h2>
      <p>
        You can see and change your data in your settings. You can also ask for a copy of it, or for
        it to be corrected or deleted, or object to how it is used. If you live in the European
        Union, you can complain to your data protection authority as well. The legal reasons for
        processing are providing the service you signed up for, keeping it secure, and a legitimate
        interest in knowing which pages are used.
      </p>

      <h2>Children</h2>
      <p>You must be at least 16 years old to have an account.</p>

      <h2>Contact and changes</h2>
      <p>
        Code-Space is run by one person: <Contact />. If this policy changes, the new version is
        published here with a new date. Earlier versions are in the history of the public source
        code.
      </p>
    </Prose>
  );
}
