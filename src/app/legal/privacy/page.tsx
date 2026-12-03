import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/layout/prose";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Privacy policy" };

// NOTE FOR THE OWNER: generic starting text — adapt it (GDPR controller details, retention, etc.) before launch.
export default function PrivacyPage() {
  return (
    <LegalPage eyebrow="Legal" title="Privacy policy">
      <p>This policy explains how {env.siteName} processes personal data when you use the Platform.</p>
      <h2>Data we collect</h2>
      <ul>
        <li>Account data: email address, username, profile information you choose to publish.</li>
        <li>Transaction data: orders, licenses and payout records. Card details are handled by Stripe and never stored by us.</li>
        <li>
          Usage data: plays and likes (favorites), used to power charts and recommendations. When you like a beat, its producer can see that
          you liked it, with your name, username and profile picture. Other visitors only see how many likes a beat has. A producer you have
          blocked doesn&apos;t see your likes.
        </li>
        <li>
          Plug-in downloads: when you download a plug-in, we record your account and email address, which plug-in, system and
          version, and when. Only the site&apos;s administrators can see this.
        </li>
        <li>
          Plug-in update checks: when you open one of our plug-ins in your DAW, it asks this website, at most every few hours, which
          version is the newest, so it can tell you about updates. It sends only which plug-in it is: nothing about you, your
          account, your computer or your music, and we don&apos;t record these checks.
        </li>
        <li>
          Messages: the text of direct messages you send and receive, when they were sent and read, and the people you block.
          Only you and the person you&apos;re talking to can read a conversation. While you write a message, the other person sees
          that you&apos;re typing (this isn&apos;t stored). If you delete a conversation it disappears from your account; the other
          person keeps their copy.
        </li>
        <li>
          Group chats: everyone in a group can read its messages, including messages sent before they were added, and sees who is in
          it, who has read the latest message and who is typing. Anyone in a group can change its name and picture and add people;
          the person who runs it can remove people. When you leave a group, the messages you sent stay in it. Pinned messages are
          visible to everyone in the conversation.
        </li>
        <li>
          Quick Search: the beats you like there go to your Favorites, as with any like. The beats you skip (and roughly how
          long you listened first) are saved to your account to pick better beats for you; only you can see them, and
          &ldquo;Start over&rdquo; clears them. Signed out, your likes and skips stay in your browser until you sign in.
        </li>
        <li>
          Notifications: when you like a beat, buy or download it for free, follow someone, invite a producer to co-produce or answer
          their invite, the producer or person concerned gets a notification with your name, username and profile picture and the time it happened.
          Taking back a like or a follow removes its notification.
        </li>
      </ul>
      <h2>How we use it</h2>
      <p>To provide the marketplace, deliver purchased files and messages, issue license agreements, pay sellers, prevent fraud and abuse, and send transactional emails such as order confirmations.</p>
      <h2>Processors</h2>
      <p>We use Supabase (database, authentication and file storage), Stripe (payments and payouts) and an email delivery provider. They process data on our behalf under data-processing agreements.</p>
      <h2>Your rights</h2>
      <p>Under the GDPR you may request access to, correction or deletion of your personal data, and object to certain processing. Profile data can be edited at any time from your account.</p>
      <h2>Cookies</h2>
      <p>
        We use necessary cookies and local storage to keep you signed in, protect your account, remember your cart and the currency or look you
        pick. Preferences such as the player volume are only stored with your consent. We don&apos;t use advertising or tracking cookies. See the <Link href="/legal/cookies">cookie policy</Link> for the full list
        and to change your choice.
      </p>
    </LegalPage>
  );
}
