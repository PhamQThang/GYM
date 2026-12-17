import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { Select } from '@/src/shared/ui/Select';

it('renders a labelled native select with the form attributes and selected option', () => {
  const markup = renderToStaticMarkup(
    <Select
      label="Nhóm cơ"
      id="muscles"
      name="muscle"
      disabled
      defaultValue="back"
    >
      <option value="">Tất cả nhóm cơ</option>
      <option value="back">Lưng</option>
    </Select>
  );
  expect(markup).toContain('for="muscles"');
  expect(markup).toContain('Nhóm cơ');
  expect(markup).toContain('<select');
  expect(markup).toContain('id="muscles"');
  expect(markup).toContain('name="muscle"');
  expect(markup).toContain('disabled=""');
  expect(markup).toContain('selected="">Lưng</option>');
});
