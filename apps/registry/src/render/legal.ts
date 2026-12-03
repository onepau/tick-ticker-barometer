/**
 * /privacy and /terms. DRAFT for Paul's review: wording, controller details and the
 * licence in particular. While LEGAL_DRAFT is true both pages carry a banner and are
 * noindex; set it to false once Paul has approved the text.
 */
import { crumbs, escapeHtml, layout } from "./html.ts";
import type { Page } from "./pages.ts";

export const LEGAL_DRAFT = true;
export const LEGAL_UPDATED = "2 December 2026";

const banner = LEGAL_DRAFT
  ? `<div class="note" role="note"><strong>Draft.</strong> This text is awaiting review and may change before accounts open.</div>`
  : "";

function legal(origin: string, title: string, path: string, description: string, body: string): Page {
  return {
    html: layout(
      origin,
      { title, description, canonical: path, noindex: LEGAL_DRAFT },
      `${crumbs([{ name: title }])}
  <header class="page-head"><span class="eyebrow">Legal</span><h1 class="display">${escapeHtml(title)}</h1>
    <p class="small">Last updated ${LEGAL_UPDATED}</p></header>
  ${banner}
  <div class="prose">${body}</div>`,
    ),
  };
}

export function privacyPage(origin: string): Page {
  return legal(
    origin,
    "Privacy notice",
    "/privacy",
    "How the tick-ticker brand registry and price tracker handle personal data.",
    `<h2>Who is responsible</h2>
<p>The controller is Paul O'Neil, publisher of tick-ticker.com [Paul to confirm: legal name and postal address]. Contact: <a href="/contact">the contact form</a>.</p>

<h2>Reading the site</h2>
<p>You can read the registry and price pages without an account. The site sets no cookies and uses no tracking for anonymous visitors. Cloudflare, which hosts the site, processes technical data such as your IP address to deliver pages and protect them from abuse.</p>

<h2>Contact form</h2>
<p>A message is stored so that we can answer it and is deleted once it has been dealt with. Your IP address is not kept: only a one-way hash, used to limit each sender to five messages an hour.</p>

<h2>Accounts</h2>
<p>If you register we store your email address, the display name you chose, the version of the terms you accepted and the dates you registered, confirmed and last signed in. Your display name is shown with what you contribute. Your email address is never shown.</p>
<p>When you sign in we set one cookie, <code>__Host-tt_sid</code>. It is strictly necessary to keep you signed in, and it is set only after you sign in. It lasts up to 90 days, or 30 days after you last visit.</p>
<p>We also keep a one-way hash of your IP address and of your email address to limit sign-in requests and prevent abuse. Sign-in links are stored only as hashes and expire after 15 minutes.</p>

<h2>Contributions</h2>
<p>Prices you report and comments you write are checked by hand before anything is published. Until then only you and the moderator can see them. Content that is rejected, and the IP hashes stored with it, are deleted after 90 days (see below).</p>
<h3>Automated spam checks</h3>
<p>When you send a price or a comment, simple rules look at it (for example how many links it has, whether it repeats the same text, and how old your account is), and the text is also sent to Cloudflare Workers AI, a safety-classification model hosted by Cloudflare, which rates it as safe or unsafe. These checks only decide the order in which the moderator reads things: nothing is approved, rejected or hidden automatically, and a person always makes the decision. The rule results and the rating are stored with your contribution and deleted with it. Cloudflare does not keep the text sent to the model for training. If the AI service is unavailable or busy, the text is simply not scored. To keep the service usable we also limit how many prices and comments one account, and one network address, can send in a day.</p>
<h3>Optional email notices</h3>
<p>On your account page you can ask for an email when something you sent is approved or rejected (a rejection includes the reason). It is off unless you turn it on, it uses the same address and email provider as sign-in, and you can turn it off at any time.</p>
<h3>Photos</h3>
<p>When you report a price you may attach one photo (JPEG, PNG or WebP, up to 5 MB). Before the photo is stored we remove the metadata it carries, such as camera details, the date and any GPS location, without changing the picture itself. The one thing we keep is the rotation flag, so that a photo taken sideways is shown the right way up. We store only that cleaned copy, in Cloudflare R2 file storage; the original is not kept. The photo is seen only by you and the moderator until it is approved, and then it is shown next to your report. If your report is rejected or you withdraw it while it is pending, the photo is deleted at once. Please do not photograph people or include anything that identifies you or someone else.</p>

<h2>Why we use your data</h2>
<ul>
<li><strong>Running your account and publishing your contributions</strong>: to provide the service you asked for (contract).</li>
<li><strong>Limiting abuse and keeping the service secure</strong>: our legitimate interest in protecting the site and its readers.</li>
<li><strong>Answering your messages</strong>: our legitimate interest, or taking steps at your request.</li>
</ul>

<h2>Who else handles your data</h2>
<ul>
<li><strong>Cloudflare, Inc.</strong>: hosting, the database, file storage for photos, and the Turnstile check that tells people from robots on the sign-up and sign-in forms.</li>
<li><strong>Resend</strong>: sends the sign-in emails and, if you opt in, the approval notices. It receives your email address and the message.</li>
<li><strong>Cloudflare Workers AI</strong>: rates the text you send as safe or unsafe, as described under automated spam checks.</li>
</ul>
<p>These providers may process data outside Switzerland and the European Economic Area, under standard contractual clauses or an adequacy decision where one applies.</p>

<h2>How long we keep it</h2>
<ul>
<li>Account details: until you delete your account.</li>
<li>Accounts that are never confirmed: 7 days.</li>
<li>Rejected, withdrawn and deleted prices and comments, and their reports and photos: deleted after 90 days.</li>
<li>IP hashes stored with accounts, prices and comments: cleared after 90 days.</li>
<li>Expired sign-in links and sessions: deleted automatically.</li>
<li>Daily counters of the AI checks (numbers only, no content): 90 days.</li>
<li>Sign-in request records: 2 days.</li>
</ul>

<h2>Deleting your account</h2>
<p>You can delete your account at any time from your account page. Your sign-in is removed, your email address is cleared, your name becomes “Deleted reader” and your comments are deleted. Prices you reported that have been published stay, shown as from “a reader”, because they are part of the price record; any photo attached to them is deleted.</p>

<h2>Your rights</h2>
<p>Under the Swiss Federal Act on Data Protection and the GDPR you may ask to see, correct, export or delete your data and object to its use. From your account page you can download your data and delete your account yourself. For anything else, use <a href="/contact">the contact form</a>. You may also complain to your data protection authority.</p>`,
  );
}

export function termsPage(origin: string): Page {
  return legal(
    origin,
    "Terms of use",
    "/terms",
    "Terms for readers who create an account, report prices or comment on the tick-ticker price pages.",
    `<h2>What this is</h2>
<p>The brand registry and price tracker are free to read. An account lets you report prices and comment. By creating one you accept these terms.</p>

<h2>Your account</h2>
<ul>
<li>One person, one account, with an email address you control.</li>
<li>Choose a display name that is not misleading and does not imitate a person, a brand or the site.</li>
<li>We may suspend or remove an account that breaks these terms.</li>
</ul>

<h2>What you may post</h2>
<ul>
<li>Prices you have genuinely seen, with where you saw them, and optionally a photo you took yourself of the price tag or label, without people in it.</li>
<li>Comments about the watches and prices on the page.</li>
<li>Nothing unlawful, abusive, misleading or defamatory; no advertising, spam or personal data about others; nothing you do not have the right to post.</li>
</ul>

<h2>Moderation</h2>
<p>Everything is read before it is published. We may reject, edit or remove any contribution without giving a reason. Reader-reported prices are shown apart from the tracker's own prices and are not checked against the brand.</p>

<h2>Licence to your contributions</h2>
<p>You keep ownership. You give tick-ticker a free, non-exclusive licence to display your contributions on this site for as long as they are published, and to make the copies needed to run it. [Paul to confirm: whether this should be broader, for example to quote contributions elsewhere on tick-ticker.com.] When you delete your account your comments are deleted; published prices stay, without your name.</p>

<h2>No advice, no guarantee</h2>
<p>Prices are information, not advice or an offer to sell. We do not guarantee that any price, reported or official, is accurate or current. The service is provided as it is, and we are not liable for loss arising from using it, except where the law does not allow that limit.</p>

<h2>Changes and law</h2>
<p>We may change these terms and will show the date above; the version you accepted is recorded with your account. Swiss law applies [Paul to confirm: place of jurisdiction].</p>`,
  );
}
