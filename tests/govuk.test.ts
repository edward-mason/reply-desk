import { htmlToText } from '../lib/govuk.mjs';

describe('htmlToText', () => {
  test('a table row keeps its column headings, so a figure can be traced to what it measures', () => {
    const html = `
      <table>
        <thead>
          <tr>
            <th scope="col">Time after the deadline</th>
            <th scope="col">Penalty</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Up to 1 month</td>
            <td>&pound;150</td>
          </tr>
          <tr>
            <td>1 to 3 months</td>
            <td>&pound;375</td>
          </tr>
        </tbody>
      </table>`;
    expect(htmlToText(html)).toBe(
      ['Time after the deadline: Up to 1 month | Penalty: £150', 'Time after the deadline: 1 to 3 months | Penalty: £375'].join('\n'),
    );
  });

  test('a table with no heading row is left as plain rows', () => {
    expect(htmlToText('<table><tr><td>Main rate</td><td>25%</td></tr></table>')).toBe('Main rate | 25%');
  });

  test('a line break in the HTML source does not split a sentence', () => {
    expect(htmlToText('<p>You must register\n  within 30 days.</p>\n<p>Next.</p>')).toBe('You must register within 30 days.\nNext.');
  });

  test('list items and headings each get their own line, and scripts are dropped', () => {
    expect(htmlToText('<h2>Rates</h2><ul><li>one</li><li>two &ndash; three</li></ul><script>x()</script>')).toBe('Rates\none\ntwo - three');
  });
});
