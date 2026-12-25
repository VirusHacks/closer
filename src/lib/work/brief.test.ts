import { describe, expect, it } from 'vitest'
import { keepQuoted, normaliseQuote, shortenQuote, toCriteria, writeBrief } from './brief'

describe('brief writer and quote guard', () => {
  it('normaliseQuote straightens curly quotes, lowercases, and collapses whitespace', () => {
    expect(normaliseQuote('  Move “Northwind’s”   launch\n  date  ')).toBe(
      'move "northwind\'s" launch date',
    )
  })

  it('keepQuoted keeps criteria matching excerpts with different spacing/curly quotes and drops invented ones', () => {
    const excerpts = [
      'Hi! Can we move   the Northwind website launch from Jan 2 to Jan 9? Also let’s update the banner.',
    ]
    const kept = keepQuoted(
      [
        {
          text: 'Move launch date to Jan 9',
          sourceQuote: 'move the Northwind website launch from Jan 2 to Jan 9',
        },
        {
          text: 'Update the banner',
          sourceQuote: "let's update the banner",
        },
        {
          text: 'Add a countdown timer',
          sourceQuote: 'add a countdown timer',
        },
        {
          text: 'Too short quote',
          sourceQuote: 'Jan 9',
        },
      ],
      excerpts,
    )

    expect(kept).toHaveLength(2)
    expect(kept.map((k) => k.text)).toEqual([
      'Move launch date to Jan 9',
      'Update the banner',
    ])
  })

  it('writeBrief filters invented criteria/decisions, strips markdown **, and toCriteria assigns c1..cN', async () => {
    const fakeGenerate = (async () => ({
      object: {
        title: '**Move website launch to Jan 9**',
        ask: 'Priya asked to **move the launch date** to Jan 9 and update the banner.',
        dueAt: '2026-12-25T13:30:00Z',
        kind: 'code',
        criteria: [
          {
            text: '**Update launch date** to Jan 9',
            sourceQuote: 'move the Northwind website launch from Jan 2 to Jan 9',
          },
          {
            text: 'Update the homepage banner',
            sourceQuote: 'update the homepage banner to say Jan 9',
          },
          {
            text: 'Add analytics tracking',
            sourceQuote: 'add analytics tracking to the footer',
          },
        ],
        decisions: [
          {
            text: 'New launch date is Jan 9',
            sourceQuote: 'launch from Jan 2 to Jan 9',
          },
          {
            text: 'Invented decision',
            sourceQuote: 'never said anywhere',
          },
        ],
      },
      provider: 'groq',
      modelId: 'fake',
      latencyMs: 1,
      mode: 'structured',
    })) as any

    const draft = await writeBrief(
      [
        {
          author: 'Priya',
          provider: 'gmail',
          sentAt: new Date('2026-12-25T09:00:00Z'),
          excerpt:
            'Can we move the Northwind website launch from Jan 2 to Jan 9? Please also update the homepage banner to say Jan 9.',
        },
      ],
      { generate: fakeGenerate },
    )

    expect(draft.title).toBe('Move website launch to Jan 9')
    expect(draft.ask).not.toContain('**')
    expect(draft.criteria).toHaveLength(2)
    expect(draft.criteria[0].text).toBe('Update launch date to Jan 9')
    expect(draft.decisions).toHaveLength(1)

    const criteria = toCriteria(draft)
    expect(criteria.map((c) => c.id)).toEqual(['c1', 'c2'])
    expect(criteria.every((c) => c.status === 'unchecked')).toBe(true)
  })

  it('shortenQuote cuts an over-long quote to the sentence that best supports the point', () => {
    const long = 'Make launch date configurable\n\nThe launch date is hard-coded as Jan 2 in the site. Make it configurable in one place and set it to Jan 9.'
    expect(shortenQuote(long, 'Launch date set to Jan 9')).toBe('Make it configurable in one place and set it to Jan 9.')
    expect(shortenQuote('Can you let me know once it is live?', 'Notify when live')).toBe('Can you let me know once it is live?')
  })
})
