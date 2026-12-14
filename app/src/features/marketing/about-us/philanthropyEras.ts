/**
 * History of philanthropy: the data behind the interactive timeline on /about.
 *
 * Each era is a real chapter in how organized giving evolved. Copy follows the
 * house style: affirmative voice, no em dashes, honest framing. The closing era
 * places Mind Light in context as infrastructure we are building, not a claim of
 * traction we have already proven.
 */
export interface PhilanthropyEra {
  /** Stable id, also used for keys and anchors. */
  id: string;
  /** Short time label shown on the rail node. */
  time: string;
  /** Era title shown in the stage. */
  title: string;
  /** Two to three sentences of narrative. */
  body: string;
  /** A single concrete highlight for the era. */
  marker: string;
  /** Marks the present day era where Mind Light sits. */
  isCurrent?: boolean;
}

export const PHILANTHROPY_ERAS: PhilanthropyEra[] = [
  {
    id: 'origins',
    time: 'Antiquity',
    title: 'The love of humanity',
    body: 'The Greeks gave us the word philanthropia, the love of humanity, and treated generosity toward the city as a civic duty. Across the ancient world the wealthy funded baths, theaters, and grain for the public, while faith traditions made care for the poor a sacred obligation.',
    marker: 'philanthropia, the love of humanity',
  },
  {
    id: 'faith',
    time: 'Medieval era',
    title: 'Care through the commons',
    body: 'For centuries religious institutions organized giving on behalf of everyone else. Tithes, zakat, and tzedakah moved resources toward the sick and the hungry, and monasteries, endowments, and the first hospitals turned scattered generosity into lasting structures.',
    marker: 'Endowed hospitals and almshouses',
  },
  {
    id: 'law',
    time: '1601',
    title: 'Charity enters the law',
    body: 'Elizabethan England passed the Statute of Charitable Uses, naming the relief of poverty, the advance of education, and other public goods as charitable purposes. For the first time giving had a legal shape that courts could protect, the root of modern charity law.',
    marker: 'Statute of Charitable Uses, 1601',
  },
  {
    id: 'foundations',
    time: 'Gilded Age',
    title: 'The modern foundation',
    body: 'Andrew Carnegie argued in The Gospel of Wealth that a great fortune should be returned to society within a lifetime. He and his peers built the first large foundations and funded thousands of public libraries, turning philanthropy toward root causes and the long view.',
    marker: 'Carnegie funded roughly 2,500 libraries',
  },
  {
    id: 'sector',
    time: '20th century',
    title: 'A professional sector',
    body: 'The nonprofit became an institution in its own right. Tax exempt status, community foundations, and mass membership charities created a professional sector that partnered with government on health, education, and relief at national scale.',
    marker: 'The 501(c)(3) and the modern nonprofit',
  },
  {
    id: 'digital',
    time: '2000s',
    title: 'Giving goes online',
    body: 'The internet placed a donate button in every pocket. Crowdfunding, donor advised funds, and public ratings opened giving to anyone, and a new focus on evidence asked a sharper question of every organization. What change did this actually create?',
    marker: 'Crowdfunding and measured impact',
  },
  {
    id: 'intelligence',
    time: 'Today',
    title: 'The intelligence era',
    body: 'Software can now read, write, and predict for every organization at once. The advantage moves to institutions that pair that capability with earned trust and data they can stand behind. Mind Light is building that layer, so the people who help the world can run on infrastructure worthy of the mission.',
    marker: 'Verified data and AI as shared infrastructure',
    isCurrent: true,
  },
];
