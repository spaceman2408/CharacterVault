// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { formatChatText } from '../../../src/pages/chat/formatChatText';
import { messageSnippet } from '../../../src/services/chat/macros';

afterEach(cleanup);

it('contacts an image host only after a click, and each image asks for itself', () => {
  const view = render(<p>{formatChatText('Hi ![](https://a.test/one_a_.png)')}</p>);
  expect(view.container.querySelector('img')).toBeNull();
  expect(view.container.textContent).toBe('Hi Load image a.test');
  fireEvent.click(screen.getByRole('button', { name: /Load image/ }));
  expect(view.container.querySelector('img')?.getAttribute('src')).toBe('https://a.test/one_a_.png');
  view.rerender(<p>{formatChatText('Hi ![](https://b.test/two.png)')}</p>);
  expect(view.container.querySelector('img')).toBeNull();
  view.rerender(<p>{formatChatText('Hi ![](https://a.test/one_a_.png)')}</p>);
  expect(view.container.querySelector('img')).not.toBeNull();
});

it('offers another try when an image fails', () => {
  const view = render(<p>{formatChatText('![Map](https://a.test/broken.png)')}</p>);
  fireEvent.click(screen.getByRole('button', { name: 'Load image Map' }));
  fireEvent.error(view.container.querySelector('img')!);
  expect(screen.getByRole('button', { name: "Couldn't load. Try again Map" })).toBeTruthy();
});

it('keeps emphasis and quotes around an image, and leaves unsafe links as typed', () => {
  const view = render(<p>{formatChatText('*see ![](https://a.test/x_y_z.png)* "Yes" ![](javascript:alert)')}</p>);
  expect(view.container.querySelector('em button')).not.toBeNull();
  expect(view.container.textContent).toBe('see Load image a.test "Yes" ![](javascript:alert)');
});

it('names images in previews instead of showing their URL', () => {
  const node = { id: 'n', chatId: 'c', parentId: null, role: 'character' as const, activeSwipe: 0, createdAt: '',
    swipes: ['Hello ![](https://a.test/a.png) and ![Map](https://a.test/b.png)'] };
  expect(messageSnippet(node, { char: 'A', user: 'B' })).toBe('Hello [Image] and [Map]');
});

it('treats an HTML image like a Markdown one, along with tags that only hold it', () => {
  const text = 'Hi <div align="center">\n<a href="https://x.test"><img width="300" alt="A > B" src="https://a.test/i.png?a=1&amp;b=2"></a>\n</div> "Yes" ![](https://b.test/m.png)';
  const view = render(<p>{formatChatText(text)}</p>);
  expect(view.container.querySelector('img')).toBeNull();
  expect(view.container.textContent).toBe('Hi Load image A > B "Yes" Load image b.test');
  fireEvent.click(screen.getByRole('button', { name: 'Load image A > B' }));
  expect(view.container.querySelector('img')?.getAttribute('src')).toBe('https://a.test/i.png?a=1&b=2');

  const node = { id: 'n', chatId: 'c', parentId: null, role: 'character' as const, activeSwipe: 0, createdAt: '', swipes: [text] };
  expect(messageSnippet(node, { char: 'A', user: 'B' })).toBe('Hi [A > B] "Yes" [Image]');
});

it('leaves other HTML and unsafe image tags as typed', () => {
  const text = '<div><img src="https://a.test/a.png"> text</div> <img src="javascript:alert(1)"> <img onerror="x()"> <b>hi</b>';
  const view = render(<p>{formatChatText(text)}</p>);
  expect(view.container.textContent).toBe('<div>Load image a.test text</div> <img src="javascript:alert(1)"> <img onerror="x()"> <b>hi</b>');
});

it('stays fast on text made to be slow to scan', () => {
  const start = performance.now();
  formatChatText('<img "'.repeat(20_000));
  formatChatText('<img src=https://a.test/a.png>'.repeat(1_000));
  expect(performance.now() - start).toBeLessThan(2_000);
});
