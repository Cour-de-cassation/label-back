import { documentViews } from './fetchDocumentRows';

describe('documentViews', () => {
  it('restricts the publishable view to admins and publicators, without user info', () => {
    expect(documentViews.publishable.roles).toEqual(['admin', 'publicator']);
    expect(documentViews.publishable.withUserInfo).toBeFalsy();
  });

  it('does not expose the views with user info to publicators or annotators', () => {
    Object.values(documentViews)
      .filter(({ withUserInfo }) => withUserInfo)
      .forEach(({ roles }) => {
        expect(roles).not.toContain('publicator');
        expect(roles).not.toContain('annotator');
      });
  });
});
