import { ObjectId } from 'mongodb';
import { annotationsDiffType, documentType, settingsType, treatmentModule, treatmentType } from '@src/core';
import {
  countTreatments,
  deleteTreatments,
  findTreatmentById,
  findTreatments,
  insertTreatment,
  updateTreatmentById,
} from '../../../connectors/db/treatments';
import { assignationService } from '../../assignation';
import { createTreatment } from './createTreatment';
import { fetchAnnotationsDiffDetailsForDocument } from './fetchAnnotationsDiffDetailsForDocument';
import { updateTreatment } from './updateTreatment';

export { treatmentService };

const treatmentService = {
  createTreatment,
  fetchAnnotationsDiffDetailsForDocument,
  updateTreatment,

  async countTreatmentsByDocumentId({ documentId }: { documentId: documentType['_id'] }) {
    return countTreatments({ documentId });
  },

  async createEmptyTreatment({
    documentId,
    source,
  }: {
    documentId: documentType['_id'];
    source: treatmentType['source'];
  }): Promise<treatmentType['_id']> {
    const previousTreatments = await findTreatments({ documentId });
    const sortedTreatments = treatmentModule.lib.sortInConsistentOrder(previousTreatments);
    const order = sortedTreatments.length > 0 ? sortedTreatments[sortedTreatments.length - 1].order + 1 : 0;

    const treatment = treatmentModule.lib.buildEmpty({
      annotationsDiff: { before: [], after: [] },
      documentId,
      order,
      source,
    });

    await insertTreatment(treatment);

    return treatment._id;
  },

  async deleteTreatmentsByDocumentId(documentId: treatmentType['documentId']) {
    await deleteTreatments({ documentId });
  },

  async fetchAnnotationsOfDocument(documentId: ObjectId) {
    const treatments = await findTreatments({ documentId });
    return treatmentModule.lib.computeAnnotations(treatments);
  },

  async fetchTreatmentsByDocumentId(documentId: ObjectId) {
    return findTreatments({ documentId });
  },

  /** Marks the treatment as being worked on; the elapsed time is added to its duration only if the user was active */
  async trackTreatmentActivity(treatmentId: treatmentType['_id'], { isActive }: { isActive: boolean }) {
    const now = new Date().getTime();
    if (!isActive) {
      await updateTreatmentById(treatmentId, { lastUpdateDate: now });
      return;
    }

    const treatment = await findTreatmentById(treatmentId);
    const elapsedTimeSinceLastUpdate = now - treatment.lastUpdateDate;
    const duration =
      elapsedTimeSinceLastUpdate < treatmentModule.lib.getTimeThresholdToUpdateDuration()
        ? elapsedTimeSinceLastUpdate + treatment.duration
        : treatment.duration;

    await updateTreatmentById(treatmentId, { duration, lastUpdateDate: now });
  },

  async updateTreatmentForDocumentIdAndUserId(
    {
      annotationsDiff,
      documentId,
      userId,
    }: { annotationsDiff: annotationsDiffType; documentId: ObjectId; userId: ObjectId },
    settings: settingsType,
  ) {
    const assignation = await assignationService.findOrCreateByDocumentIdAndUserId({ documentId, userId });
    return updateTreatment({ annotationsDiff, assignation, settings });
  },
};
