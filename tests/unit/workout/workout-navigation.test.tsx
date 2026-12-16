import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import Workout from '@/src/features/workout/ui/Workout';
import { WORKOUT_TABS } from '@/src/shared/routing/navigation';

it.each(WORKOUT_TABS)(
  'renders the $label tab in the personal tracker',
  ({ label, path }) => {
    const markup = renderToStaticMarkup(
      <MemoryRouter initialEntries={[path]}>
        <Workout>
          <p>Bài tập</p>
        </Workout>
      </MemoryRouter>
    );
    expect(markup).toContain('Menu tập luyện');
    expect(markup).toMatch(
      new RegExp('aria-current="page"[^>]*>' + label + '</a>')
    );
    for (const tab of WORKOUT_TABS)
      expect(markup).toContain('href="' + tab.path + '"');
  }
);
