import { flatten } from 'lodash';
import {
  ressourceFilterModule,
  ressourceFilterType,
  settingsType,
  statisticsCreator,
  treatmentModule,
} from '@src/core';
import { findDocumentsWithTreatments } from '../../../connectors/db/documents';
import { findStatistics } from '../../../connectors/db/statistics';
import { buildRessourceFilterRequest } from '../../ressourceFilter';

export { fetchFilteredStatistics };

async function fetchFilteredStatistics(filter: ressourceFilterType, settings: settingsType) {
  const statistics = await findStatistics(buildRessourceFilterRequest(filter));
  const doneDocumentStatistics = await computeStatisticsFromDoneDocuments();
  return [...statistics, ...doneDocumentStatistics];

  async function computeStatisticsFromDoneDocuments() {
    // Necessary conditions only: the complete filter is applied by filterTreatedDocuments
    const documentsWithTreatments = await findDocumentsWithTreatments(
      {
        status: { $in: ['done', 'locked'] },
        ...(filter.publicationCategory ? { publicationCategory: filter.publicationCategory } : {}),
        ...(filter.route ? { route: filter.route } : {}),
        ...(filter.source ? { source: filter.source } : {}),
        ...(filter.jurisdiction ? { 'decisionMetadata.jurisdiction': filter.jurisdiction } : {}),
      },
      { assignedUserId: filter.userId },
    );

    const treatedDocuments = documentsWithTreatments.map(({ assignations, treatments, ...document }) => ({
      document,
      treatments,
      humanTreatments: treatmentModule.lib.extractHumanTreatments(treatments, assignations),
    }));

    const filteredTreatedDocuments = ressourceFilterModule.lib.filterTreatedDocuments({
      ressourceFilter: filter,
      treatedDocuments,
    });

    return flatten(
      filteredTreatedDocuments.map(({ document, treatments, humanTreatments }) =>
        statisticsCreator.buildFromDocument({
          humanTreatments,
          document,
          treatments,
          settings,
        }),
      ),
    );
  }
}
