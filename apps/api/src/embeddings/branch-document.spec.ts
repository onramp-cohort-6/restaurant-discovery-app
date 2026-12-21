import { buildBranchDocument, type BranchDocumentRow } from './branch-document';

describe('buildBranchDocument', () => {
  const branch: BranchDocumentRow = {
    name: 'Trattoria Sole Gemmayzeh',
    avgPricePerPerson: 25,
    archivedAt: null,
    area: { name: 'Gemmayzeh', city: 'Beirut' },
    restaurant: {
      name: 'Trattoria Sole',
      description: 'Fresh pasta every day.',
      cuisine: { name: 'Italian' },
    },
    tags: [{ tag: { name: 'Cozy' } }, { tag: { name: 'Quiet' } }],
    reviewSummary: {
      headline: 'Great pasta, slow service',
      loved: ['Carbonara', 'Tiramisu'],
      watchOut: ['Busy on weekends'],
    },
  };

  it('describes what the public page shows', () => {
    expect(buildBranchDocument(branch)).toBe(
      [
        'Trattoria Sole Gemmayzeh (Trattoria Sole)',
        'Italian restaurant in Gemmayzeh, Beirut',
        'About 25 USD per person',
        'Ambiance and amenities: Cozy, Quiet',
        'Fresh pasta every day.',
        'What diners say: Great pasta, slow service',
        'Loved: Carbonara; Tiramisu',
        'Watch out for: Busy on weekends',
      ].join('\n'),
    );
  });

  it('leaves out what a branch does not have', () => {
    expect(
      buildBranchDocument({
        ...branch,
        avgPricePerPerson: null,
        restaurant: { ...branch.restaurant, description: null },
        tags: [],
        reviewSummary: null,
      }),
    ).toBe(
      'Trattoria Sole Gemmayzeh (Trattoria Sole)\nItalian restaurant in Gemmayzeh, Beirut',
    );
  });
});
