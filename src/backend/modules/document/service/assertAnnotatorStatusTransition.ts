import { documentModule, documentType } from '@src/core';
import { HttpError } from '../../../utils/errors';

export { assertAnnotatorStatusTransition };

/** An annotator can only move a document being treated to its next status, or lock it */
function assertAnnotatorStatusTransition(
  { status, route }: Pick<documentType, 'status' | 'route'>,
  targetStatus: documentType['status'],
) {
  const isAllowed =
    (status === 'pending' || status === 'saved') &&
    (targetStatus === 'locked' || targetStatus === documentModule.lib.getNextStatus({ status, route }));
  if (!isAllowed) {
    throw new HttpError(403, `An annotator cannot change the document status from "${status}" to "${targetStatus}"`);
  }
}
