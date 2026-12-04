// Terms of use and the beta note. Shared by the app (#/terms, #/beta) and the setup questionnaire on sireneum.com,
// so both always show the same words. Plain HTML strings; change TERMS_DATE when the terms change.
// Not legal advice: have these reviewed before charging money.
export const TERMS_DATE = "December 2, 2026";
export const CONTACT = "design@sireneum.com";

export const TERMS_HTML = `
<p>These terms cover the group planning apps made by Sireneum (“Sireneum,” “we,” “us”), the setup questionnaire at sireneum.com/makeplans, and the drawings we make for your group. By filling out the questionnaire or using a group's app, you agree to them.</p>

<h3>What it's for</h3>
<p>Each app helps a private group of people plan things together: trips, dinners, holidays, reunions and similar gatherings. The person who sets up an app (the “organizer”) decides who can join.</p>

<h3>What it's not for</h3>
<p>Don't use the questionnaire or any app to plan, promote or organize anything illegal or harmful, including:</p>
<ul>
  <li>violence, threats or harassment of anyone, inside or outside the group;</li>
  <li>anything that exploits or endangers children;</li>
  <li>buying or selling illegal goods or services, or other crimes;</li>
  <li>discrimination, hate, or targeting people for who they are;</li>
  <li>collecting other people's personal information without their permission;</li>
  <li>spam, scams, or anything meant to mislead people about who you are.</li>
</ul>
<p>We may suspend or remove an app, its content or a member's access if we believe these terms are being broken, and we may report illegal activity to the authorities.</p>

<h3>Pictures and other things you upload</h3>
<ul>
  <li>Only upload pictures, text and files you own or have the right to use, and that you have permission to share with your group and with us.</li>
  <li>You keep every right you have in what you upload. Sireneum claims no ownership of it.</li>
  <li>You give Sireneum permission to store, resize, tint, display and analyze what you upload only to run your group's app and make its drawings.</li>
  <li>You are responsible for what you upload. Sireneum is not liable for any picture or content uploaded in violation of these terms, or for how it is used by people who upload it. If you believe something in an app infringes your rights, email us and we'll take a look and remove it if needed.</li>
</ul>

<h3>The drawings we make for you</h3>
<p>The drawings, emblems and stickers made for your group are yours to use for your group, including outside the app. They're generated with the help of AI from your answers and pictures, so they may sometimes resemble other things; don't use them as a trademark or logo for a business. We won't show your group's drawings publicly as examples of our work without asking first.</p>

<h3>Your information</h3>
<ul>
  <li>Each app keeps what its members put in it: names, contact details members choose to share, plans, votes and messages. Only members of that app can see it, plus Sireneum if an organizer allows it in the app (read-only, up to 14 days at a time; organizers get an email each time Sireneum looks in).</li>
  <li>We use email addresses to send sign-in codes and notifications, never for marketing.</li>
  <li>We don't sell anyone's information or show ads.</li>
  <li>During the beta we also collect the things described in the beta note below.</li>
  <li>An organizer can ask us to delete their group's app and everything in it at any time.</li>
</ul>

<h3>No guarantees</h3>
<p>The apps are provided “as is.” We work to keep them running and your information safe, but we can't promise they'll always be available or error-free. Don't rely on an app as the only copy of anything important. To the extent the law allows, Sireneum is not liable for indirect or consequential losses, and our total liability is limited to what you paid us in the 12 months before the claim (during the free beta, that's $0).</p>

<h3>Changes</h3>
<p>We may update these terms. When we do, we'll change the date below and, for significant changes, tell organizers by email. Using an app after a change means you accept the new terms.</p>

<h3>Contact</h3>
<p>Questions or concerns: <a href="mailto:${CONTACT}">${CONTACT}</a>. These terms are governed by the laws of Arizona, USA.</p>
<p class="small muted">Last updated ${TERMS_DATE}.</p>`;

export const BETA_NOTE_HTML = `
<p>Thanks for testing this. A few things to know:</p>
<ul>
  <li><b>It's free during the beta.</b> Nothing is charged, and you won't be charged later for this beta app without agreeing to it first.</li>
  <li><b>It will change.</b> Things may move, break or get fixed while you use it. We may need to reset or end a beta app; we'll tell the organizer first whenever we can.</li>
  <li><b>What we track:</b> how long setup takes and which choices people make, plus daily counts of how the app gets used (how many people joined, how many plans, votes and messages). Counts only: we don't read your plans or messages for this.</li>
  <li><b>What you tell us:</b> anything you send with “Send feedback” and the short survey after an event comes straight to Sireneum, along with which page you were on.</li>
  <li><b>Errors:</b> if something breaks, the app sends us the error message so we can fix it.</li>
</ul>
<p>Honest feedback, including “this was confusing” or “we didn't use it,” is the most useful thing you can give us.</p>`;
