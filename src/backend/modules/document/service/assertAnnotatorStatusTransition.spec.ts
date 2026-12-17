import { assertAnnotatorStatusTransition } from './assertAnnotatorStatusTransition';

describe('assertAnnotatorStatusTransition', () => {
  it('allows the next status and locking of a document being treated', () => {
    expect(() => assertAnnotatorStatusTransition({ status: 'pending', route: 'exhaustive' }, 'saved')).not.toThrow();
    expect(() => assertAnnotatorStatusTransition({ status: 'saved', route: 'exhaustive' }, 'done')).not.toThrow();
    expect(() =>
      assertAnnotatorStatusTransition({ status: 'saved', route: 'confirmation' }, 'toBeConfirmed'),
    ).not.toThrow();
    expect(() => assertAnnotatorStatusTransition({ status: 'saved', route: 'exhaustive' }, 'locked')).not.toThrow();
  });

  it('forbids other transitions with a 403', () => {
    expect(() => assertAnnotatorStatusTransition({ status: 'saved', route: 'confirmation' }, 'done')).toThrow(
      expect.objectContaining({ statusCode: 403 }),
    );
    expect(() => assertAnnotatorStatusTransition({ status: 'saved', route: 'exhaustive' }, 'free')).toThrow();
    expect(() => assertAnnotatorStatusTransition({ status: 'done', route: 'exhaustive' }, 'locked')).toThrow();
    expect(() => assertAnnotatorStatusTransition({ status: 'free', route: 'exhaustive' }, 'pending')).toThrow();
  });
});
