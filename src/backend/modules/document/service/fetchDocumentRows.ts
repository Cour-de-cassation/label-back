import { documentModule, documentType, settingsType, treatmentModule, userType } from '@src/core';
import { Filter } from 'mongodb';
import { findDocumentRows } from '../../../connectors/db/documents';
import { findTreatments } from '../../../connectors/db/treatments';

export { documentViews, fetchDocumentRows, publicationCategoryLettersFilter };
export type { documentViewType };

function publicationCategoryLettersFilter(publicationCategoryLetters: string[]) {
  return publicationCategoryLetters.map((publicationCategoryLetter) => ({
    publicationCategory: { $in: [publicationCategoryLetter] },
  }));
}

/** Documents lists: who can see them, which documents they contain and which infos they show */
const documentViews: Record<
  'untreated' | 'toBeConfirmed' | 'treated' | 'publishable',
  {
    roles: userType['role'][];
    filter: () => Filter<documentType>;
    withUserInfo?: boolean;
    withTreatmentsSummary?: boolean;
    withAnnotationsCounts?: boolean;
  }
> = {
  untreated: {
    roles: ['admin', 'scrutator'],
    filter: () => ({ status: { $in: ['free', 'pending', 'saved', 'locked'] } }),
    withUserInfo: true,
  },
  toBeConfirmed: {
    roles: ['admin', 'scrutator'],
    filter: () => ({ status: 'toBeConfirmed' }),
    withUserInfo: true,
    withTreatmentsSummary: true,
  },
  treated: {
    roles: ['admin', 'scrutator'],
    filter: () => ({ status: 'done' }),
    withUserInfo: true,
    withTreatmentsSummary: true,
    withAnnotationsCounts: true,
  },
  // Publicators must not see who treated the documents
  publishable: {
    roles: ['admin', 'publicator'],
    filter: () => ({
      $or: [
        { route: { $in: ['confirmation'] } },
        ...publicationCategoryLettersFilter(documentModule.lib.publicationHandler.getPublishedPublicationCategory()),
      ],
    }),
  },
};

type documentViewType = keyof typeof documentViews;

async function fetchDocumentRows(view: documentViewType, settings: settingsType) {
  const { filter, ...options } = documentViews[view];
  const rows = await findDocumentRows({ filter: filter(), ...options });
  if (!options.withAnnotationsCounts) {
    return rows;
  }

  return Promise.all(
    rows.map(async ({ humanTreatmentsCount, humanTreatmentIds, ...row }) => {
      if (humanTreatmentsCount === 0) {
        throw new Error(`No human treatment found for document ${row.document._id.toHexString()}`);
      }
      if (!humanTreatmentIds) {
        return row;
      }

      // Several human treatments: annotations counts depend on the settings
      const humanTreatments = (await findTreatments({ _id: { $in: humanTreatmentIds } })).sort(
        (treatment1, treatment2) => treatment1.order - treatment2.order,
      );
      const { subAnnotationsNonSensitiveCount, surAnnotationsCount, subAnnotationsSensitiveCount } =
        treatmentModule.lib.aggregateTreatmentInfo(humanTreatments, settings);

      return {
        ...row,
        statistic: { subAnnotationsNonSensitiveCount, surAnnotationsCount, subAnnotationsSensitiveCount },
      };
    }),
  );
}
