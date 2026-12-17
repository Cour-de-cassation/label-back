import { buildAnonymizer, dateBuilder, documentModule, documentType, indexer, settingsModule } from '@src/core';
import { buildCallAttemptsRegulator } from '../../../utils/callAttemptsRegulator/callAttemptsRegulator';
import { logger } from '../../../utils';
import { settingsLoader } from '../../../lib/settingsLoader';
import {
  countDocumentsByStatus,
  deleteDocumentById,
  findDocument,
  findDocumentById,
  findDocuments,
  updateDocumentById,
} from '../../../connectors/db/documents';
import { assignationService } from '../../assignation';
import { problemReportService } from '../../problemReport';
import { treatmentService } from '../../treatment';
import { buildFetchDocumentsForUser } from './fetchDocumentsForUser';
import { fetchDocumentRows, publicationCategoryLettersFilter } from './fetchDocumentRows';

export { documentService };

const DELAY_BETWEEN_FETCH_DOCUMENT_ATTEMPTS_IN_SECONDS = 60 * 60 * 1000;

const MAX_FETCH_DOCUMENT_ATTEMPTS = 300;

const { checkCallAttempts } = buildCallAttemptsRegulator(
  MAX_FETCH_DOCUMENT_ATTEMPTS,
  DELAY_BETWEEN_FETCH_DOCUMENT_ATTEMPTS_IN_SECONDS,
);

const documentService = {
  assertDocumentIsPublishable,
  assertDocumentStatus,
  countDocumentsByStatus,
  deleteDocument,
  fetchAllDocumentsByIds,
  fetchAllExportableDocuments: () => findDocuments({ status: 'done' }),
  fetchAnonymizedDocumentText,
  fetchDocument: findDocumentById,
  fetchDocumentBySourceAndDocumentNumber,
  fetchDocumentRows,
  fetchDocumentStatus,
  fetchDocumentsForUser: buildFetchDocumentsForUser(checkCallAttempts),
  fetchDocumentsReadyToExport,
  fetchFreeDocumentsIds,
  fetchPublishableDocumentsToExport,
  resetDocument,
  resetDocumentReviewStatus,
  updateDocumentReviewStatus,
  updateDocumentRoute,
  updateDocumentStatus,
};

function assertDocumentWasFound(document: documentType | undefined, _id: documentType['_id']) {
  if (!document) {
    throw new Error(`The document ${_id.toHexString()} was not found in the document collection`);
  }
  return document;
}

async function assertDocumentIsPublishable(documentId: documentType['_id']) {
  const document = await findDocumentById(documentId);
  const publishedPublicationCategoryLetters = documentModule.lib.publicationHandler.getPublishedPublicationCategory();

  if (document.status !== 'done') {
    throw new Error(`The document is not publishable, because its current status is "${document.status}"`);
  }
  if (
    !publishedPublicationCategoryLetters.some((publicationCategoryLetter) =>
      document.publicationCategory.includes(publicationCategoryLetter),
    )
  ) {
    throw new Error(
      `The document is not publishable, because its publication category is "${document.publicationCategory.join(
        ', ',
      )}"`,
    );
  }
  return true;
}

async function assertDocumentStatus({
  documentId,
  status,
}: {
  documentId: documentType['_id'];
  status: documentType['status'];
}) {
  const document = await findDocumentById(documentId);
  if (document.status !== status) {
    throw new Error(`The document status "${document.status}" does not match the following: "${status}"`);
  }
  return true;
}

async function deleteDocument(id: documentType['_id']) {
  await assignationService.deleteAssignationsByDocumentId(id);
  await treatmentService.deleteTreatmentsByDocumentId(id);
  await problemReportService.deleteProblemReportsByDocumentId(id);
  await deleteDocumentById(id);
}

async function fetchAllDocumentsByIds(documentIds: documentType['_id'][]) {
  const documents = await findDocuments({ _id: { $in: documentIds } });
  const documentsByIds = indexer.indexBy(documents, ({ _id }) => _id.toHexString());
  indexer.assertEveryIdIsDefined(
    documentIds.map((documentId) => documentId.toHexString()),
    documentsByIds,
    (_id) => `The document id ${_id} has no matching document`,
  );
  return documentsByIds;
}

async function fetchAnonymizedDocumentText(documentId: documentType['_id']) {
  const document = await findDocumentById(documentId);
  const annotations = await treatmentService.fetchAnnotationsOfDocument(documentId);
  const settings = settingsLoader.getSettings();
  const settingsForDocument = settingsModule.lib.computeFilteredSettings(
    settings,
    document.decisionMetadata.categoriesToOmit,
    document.decisionMetadata.additionalTermsToAnnotate,
    document.decisionMetadata.motivationOccultation,
  );
  const seed = Number(document.documentNumber) || 0;
  const anonymizer = buildAnonymizer(settingsForDocument, annotations, seed);
  return anonymizer.anonymizeDocument(document).text;
}

async function fetchDocumentBySourceAndDocumentNumber({
  source,
  documentNumber,
}: {
  source: documentType['source'];
  documentNumber: documentType['documentNumber'];
}) {
  const documentNumberAsNumber = parseInt(documentNumber.toString());
  return findDocument({
    source,
    documentNumber: isNaN(documentNumberAsNumber) ? documentNumber : { $in: [documentNumber, documentNumberAsNumber] },
  });
}

async function fetchDocumentsReadyToExport(days: number) {
  return findDocuments({ status: 'done', updateDate: { $lt: dateBuilder.daysAgo(days) } });
}

async function fetchDocumentStatus(_id: documentType['_id']) {
  return (await findDocumentById(_id, ['status'])).status;
}

async function fetchFreeDocumentsIds() {
  const documents = await findDocuments({ status: 'free' }, { projection: ['_id'] });
  return documents.map(({ _id }) => _id);
}

async function fetchPublishableDocumentsToExport() {
  return findDocuments({
    status: 'done',
    $or: [
      ...publicationCategoryLettersFilter(documentModule.lib.publicationHandler.getPublishedPublicationCategory()),
      ...documentModule.lib.publicationHandler.getPrioritizedNACCodes().map((NACCode) => ({
        'decisionMetadata.NACCode': { $in: [NACCode] },
      })),
      { 'decisionMetadata.raisonInteretParticulier': { $ne: null } },
    ],
  });
}

async function resetDocument(documentId: documentType['_id']) {
  await assignationService.deleteAssignationsByDocumentId(documentId);
  await treatmentService.deleteTreatmentsByDocumentId(documentId);
}

async function resetDocumentReviewStatus(_id: documentType['_id']) {
  const updatedDocument = await updateDocumentById(_id, {
    reviewStatus: { viewerNames: [], hasBeenAmended: false },
  });
  return assertDocumentWasFound(updatedDocument, _id);
}

async function updateDocumentReviewStatus(
  _id: documentType['_id'],
  update: { hasBeenAmended?: boolean; viewerNameToAdd?: string },
) {
  const document = await findDocumentById(_id);
  const viewerNames =
    !!update.viewerNameToAdd && !document.reviewStatus.viewerNames.includes(update.viewerNameToAdd)
      ? [...document.reviewStatus.viewerNames, update.viewerNameToAdd]
      : document.reviewStatus.viewerNames;
  const hasBeenAmended =
    update.hasBeenAmended !== undefined ? update.hasBeenAmended : document.reviewStatus.hasBeenAmended;

  const updatedDocument = await updateDocumentById(_id, { reviewStatus: { viewerNames, hasBeenAmended } });
  return assertDocumentWasFound(updatedDocument, _id);
}

async function updateDocumentRoute(_id: documentType['_id'], route: documentType['route']) {
  const updatedDocument = await updateDocumentById(_id, { route });
  return assertDocumentWasFound(updatedDocument, _id);
}

async function updateDocumentStatus(_id: documentType['_id'], status: documentType['status']) {
  const updatedDocument = assertDocumentWasFound(
    await updateDocumentById(_id, { status, updateDate: new Date().getTime() }),
    _id,
  );

  if (status === 'free') {
    await assignationService.deleteAssignationsByDocumentId(_id);
  }

  logger.info({
    operations: ['other', 'updateDocumentStatus'],
    path: 'src/backend/modules/document/service/documentService.ts',
    message: `Document ${updatedDocument.source}:${updatedDocument.documentNumber} status updated to ${status}`,
    decision: {
      sourceId: updatedDocument.documentNumber.toString(),
      sourceName: updatedDocument.source,
      labelStatus: updatedDocument.status,
    },
  });

  return updatedDocument;
}
