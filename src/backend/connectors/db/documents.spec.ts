const aggregate = jest.fn();
jest.mock('../../utils', () => ({
  mongo: { getDb: () => ({ collection: () => ({ aggregate }) }) },
}));

import { countDocumentsByStatus } from './documents';

describe('countDocumentsByStatus', () => {
  it('counts the documents of every status, with 0 for the statuses without document', async () => {
    aggregate.mockReturnValue({
      toArray: async () => [
        { _id: 'free', count: 3 },
        { _id: 'done', count: 2 },
      ],
    });

    expect(await countDocumentsByStatus()).toEqual({
      loaded: 0,
      free: 3,
      pending: 0,
      saved: 0,
      locked: 0,
      toBeConfirmed: 0,
      done: 2,
    });
  });
});
