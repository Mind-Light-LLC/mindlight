/**
 * Grounded header brief above the Programs card grid (`ProgramsCardPage`), summarizing
 * active enrollments, 30-day served counts, or program counts on record.
 */
import { useProgramsPageData } from '../data/ProgramsPageDataProvider';

export function ProgramsPhilBrief() {
  const data = useProgramsPageData();
  if (data.reads.programs.state === 'loading') {
    return (
      <span data-testid="programs-phil-sentence">Loading your programs and enrollment record.</span>
    );
  }
  if (data.reads.programs.state === 'failed') {
    return (
      <span data-testid="programs-phil-sentence">Your programs could not load right now.</span>
    );
  }
  const programCount = data.programs.length;
  if (programCount === 0) {
    return (
      <span data-testid="programs-phil-sentence">
        Add your programs or import from your Form 990 and website to track enrollment, funding, and
        outcomes.
      </span>
    );
  }
  const programWord = programCount === 1 ? 'program' : 'programs';
  if (data.activeEnrollment !== null) {
    const enrolled = data.activeEnrollment.total;
    const personWord = enrolled === 1 ? 'person' : 'people';
    const verb = enrolled === 1 ? 'is' : 'are';
    return (
      <span data-testid="programs-phil-sentence">
        <b>
          {enrolled.toLocaleString('en-US')} {personWord}
        </b>{' '}
        {verb} enrolled across {programCount.toLocaleString('en-US')} {programWord}.
      </span>
    );
  }
  if (data.peopleServed !== null && data.peopleServed.active_people > 0) {
    const served = data.peopleServed.active_people;
    const personWord = served === 1 ? 'person' : 'people';
    const verb = served === 1 ? 'was' : 'were';
    return (
      <span data-testid="programs-phil-sentence">
        <b>
          {served.toLocaleString('en-US')} {personWord}
        </b>{' '}
        {verb} served in the last 30 days across {programCount.toLocaleString('en-US')}{' '}
        {programWord}.
      </span>
    );
  }
  const activeCount = data.programs.filter(
    (program) => (program.status ?? 'active').toLowerCase() === 'active',
  ).length;
  return (
    <span data-testid="programs-phil-sentence">
      <b>
        {programCount.toLocaleString('en-US')} {programWord}
      </b>{' '}
      on record, with {activeCount.toLocaleString('en-US')} active right now.
    </span>
  );
}
