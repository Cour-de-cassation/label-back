import { Express, Request, Response, NextFunction } from 'express';
import { mapValues } from 'lodash';
import { userType } from '@src/core';
import { HttpError, logger } from '../utils';
import { ENV } from '../utils/env';
import { ssoService } from '../modules/sso';
import { settingsLoader } from '../lib/settingsLoader';
import { assignationService } from '../modules/assignation';
import { documentService } from '../modules/document';
import { documentViews, documentViewType } from '../modules/document/service/fetchDocumentRows';
import { assertAnnotatorStatusTransition } from '../modules/document/service/assertAnnotatorStatusTransition';
import { problemReportService } from '../modules/problemReport';
import { statisticService } from '../modules/statistic';
import { treatmentService } from '../modules/treatment';
import { userService } from '../modules/user';
import { preAssignationService } from '../modules/preAssignation';
import { ObjectId } from 'mongodb';

export { buildApi };

const API_BASE_URL = '/label/api';

function buildApi(app: Express) {
  app.get(
    `${API_BASE_URL}/counts`,
    withAuth(['admin', 'scrutator'], async (user, req, res) => {
      const [documents, unreadProblemReports] = await Promise.all([
        documentService.countDocumentsByStatus(),
        problemReportService.countUnreadProblemReports(),
      ]);
      res.status(200).json({ documents, unreadProblemReports });
    }),
  );

  app.get(
    `${API_BASE_URL}/aggregatedStatistics`,
    withAuth(['admin', 'scrutator'], async (user, req, res) => {
      const { ressourceFilter } = req.query as any;
      const settings = settingsLoader.getSettings();

      const result = await statisticService.fetchAggregatedStatisticsAccordingToFilter(
        {
          ...ressourceFilter,
          userId: ressourceFilter.userId !== undefined ? new ObjectId(ressourceFilter.userId) : undefined,
        },
        settings,
      );
      res.status(200).json(result);
    }),
  );

  app.get(
    `${API_BASE_URL}/documentStatistics`,
    withAuth(['admin', 'scrutator'], async (user, req, res) => {
      const { documentNumber } = req.query as any;
      const result = await statisticService.fetchDocumentStatistics(documentNumber);
      res.status(200).json(result);
    }),
  );

  app.get(
    `${API_BASE_URL}/annotationsDiffDetails`,
    withAuth(['admin', 'scrutator'], async (user, req, res) => {
      const { documentId } = req.query as any;
      const result = await treatmentService.fetchAnnotationsDiffDetailsForDocument(new ObjectId(documentId));
      res.status(200).json(result);
    }),
  );

  app.get(
    `${API_BASE_URL}/annotations`,
    withAuth(['admin', 'annotator', 'scrutator'], async (user, req, res) => {
      const { documentId } = req.query as any;
      const result = await treatmentService.fetchAnnotationsOfDocument(new ObjectId(documentId));
      res.status(200).json(result);
    }),
  );

  app.get(
    `${API_BASE_URL}/anonymizedDocumentText`,
    withAuth(['admin', 'scrutator', 'publicator'], async (user, req, res) => {
      const { documentId } = req.query as any;
      const result = await documentService.fetchAnonymizedDocumentText(new ObjectId(documentId));
      res.status(200).json(result);
    }),
  );

  app.get(
    `${API_BASE_URL}/availableStatisticFilters`,
    withAuth(['admin', 'scrutator'], async (user, req, res) => {
      res.status(200).json(await statisticService.fetchAvailableStatisticFilters());
    }),
  );

  app.get(
    `${API_BASE_URL}/document`,
    withAuth(['admin', 'scrutator'], async (user, req, res) => {
      const { documentId } = req.query as any;
      if (user.role === 'admin') {
        await documentService.updateDocumentReviewStatus(new ObjectId(documentId), {
          viewerNameToAdd: user.name,
        });
      }
      const result = await documentService.fetchDocument(new ObjectId(documentId));
      res.status(200).json(result);
    }),
  );

  app.get(
    `${API_BASE_URL}/documentStatus`,
    withAuth(['admin', 'annotator'], async (user, req, res) => {
      const documentId = new ObjectId((req.query as any).documentId);
      if (user.role !== 'admin') {
        await assertDocumentIsAssignedTo(user, documentId);
      }
      res.status(200).json(await documentService.fetchDocumentStatus(documentId));
    }),
  );

  app.get(
    `${API_BASE_URL}/documentsForUser`,
    withAuth(['admin', 'annotator'], async (user, req, res) => {
      const { documentsMaxCount } = req.query as any;
      const result = await documentService.fetchDocumentsForUser(new ObjectId(user._id), documentsMaxCount);
      res.status(200).json(result);
    }),
  );

  app.get(`${API_BASE_URL}/health`, async (req, res, next) => {
    try {
      await userService.fetchUsers();
      res.status(200).json(true);
    } catch (error) {
      handleError(error, res, next);
    }
  });

  app.get(
    `${API_BASE_URL}/problemReportsWithDetails`,
    withAuth(['admin', 'scrutator'], async (user, req, res) => {
      const result = await problemReportService.fetchProblemReportsWithDetails();
      res.status(200).json(result);
    }),
  );

  app.get(
    `${API_BASE_URL}/settings`,
    withAuth(['admin', 'annotator', 'scrutator'], async (user, req, res) => {
      res.status(200).json({
        json: JSON.stringify(settingsLoader.getSettings()),
      });
    }),
  );

  app.get(
    `${API_BASE_URL}/personalStatistics`,
    withAuth(['admin', 'annotator', 'scrutator'], async (user, req, res) => {
      const settings = settingsLoader.getSettings();
      const result = await statisticService.fetchPersonalStatistics(user, settings);
      res.status(200).json(result);
    }),
  );

  app.get(
    `${API_BASE_URL}/documents`,
    withAuth(['admin', 'scrutator', 'publicator'], async (user, req, res) => {
      const { view } = req.query as { view: documentViewType };
      if (!Object.prototype.hasOwnProperty.call(documentViews, view)) {
        throw new HttpError(400, `Unknown documents view "${view}"`);
      }
      assertRole(user, documentViews[view].roles);
      const result = await documentService.fetchDocumentRows(view, settingsLoader.getSettings());
      res.status(200).json(result);
    }),
  );

  app.get(
    `${API_BASE_URL}/workingUsers`,
    withAuth(['admin', 'scrutator'], async (user, req, res) => {
      const result = await userService.fetchWorkingUsers();
      res.status(200).json(result);
    }),
  );

  app.get(
    `${API_BASE_URL}/preAssignations`,
    withAuth(['admin', 'scrutator'], async (user, req, res) => {
      const result = await preAssignationService.fetchAllPreAssignation();
      res.status(200).json(result);
    }),
  );

  app.post(
    `${API_BASE_URL}/assignDocumentToUser`,
    withAuth(['admin'], async (user, req, res) => {
      const { documentId, userId } = req.body;
      await documentService.assertDocumentStatus({
        documentId: new ObjectId(documentId),
        status: 'free',
      });
      await assignationService.createAssignation({
        documentId: new ObjectId(documentId),
        userId: new ObjectId(userId),
      });
      const result = await documentService.updateDocumentStatus(new ObjectId(documentId), 'saved');
      res.status(201).json(result);
    }),
  );

  app.post(
    `${API_BASE_URL}/deleteProblemReport`,
    withAuth(['admin'], async (user, req, res) => {
      const { problemReportId } = req.body;
      await problemReportService.deleteProblemReportById(new ObjectId(problemReportId));
      res.status(201).send();
    }),
  );

  app.post(
    `${API_BASE_URL}/deletePreAssignation`,
    withAuth(['admin'], async (user, req, res) => {
      const { preAssignationId } = req.body;
      await preAssignationService.deletePreAssignation(new ObjectId(preAssignationId));
      res.status(201).send();
    }),
  );

  app.post(
    `${API_BASE_URL}/deleteHumanTreatmentsForDocument`,
    withAuth(['admin'], async (user, req, res) => {
      const { documentId } = req.body;
      await assignationService.deleteAssignationsByDocumentId(new ObjectId(documentId));
      await documentService.updateDocumentStatus(new ObjectId(documentId), 'free');
      await documentService.resetDocumentReviewStatus(new ObjectId(documentId));
      res.status(201).send();
    }),
  );

  app.post(
    `${API_BASE_URL}/problemReport`,
    withAuth(['admin', 'annotator', 'scrutator'], async (user, req, res) => {
      const { documentId, problemText, problemType } = req.body;
      await problemReportService.createProblemReport({
        userId: new ObjectId(user._id),
        documentId: new ObjectId(documentId),
        problemText,
        problemType,
      });
      res.status(201).send();
    }),
  );

  app.post(
    `${API_BASE_URL}/deleteDocument`,
    withAuth(['admin'], async (user, req, res) => {
      const { documentId } = req.body;
      const documentToDelete = await documentService.fetchDocument(new ObjectId(documentId));
      const settings = settingsLoader.getSettings();
      await statisticService.saveStatisticsOfDocument(documentToDelete, settings, 'deleted from the interface');
      await documentService.deleteDocument(new ObjectId(documentId));
      res.status(201).send();
    }),
  );

  app.post(
    `${API_BASE_URL}/treatmentActivity`,
    withAuth(['admin', 'annotator'], async (user, req, res) => {
      const { assignationId, isActive } = req.body;
      const assignation = await fetchAssignationOwnedBy(user, new ObjectId(assignationId));
      await treatmentService.trackTreatmentActivity(assignation.treatmentId, { isActive: !!isActive });
      res.status(201).send();
    }),
  );

  app.post(
    `${API_BASE_URL}/updateDocumentStatus`,
    withAuth(['admin', 'annotator'], async (user, req, res) => {
      const { status } = req.body;
      const documentId = new ObjectId(req.body.documentId);
      if (user.role !== 'admin') {
        await assertDocumentIsAssignedTo(user, documentId);
        const document = await documentService.fetchDocument(documentId);
        assertAnnotatorStatusTransition(document, status);
      }
      const result = await documentService.updateDocumentStatus(documentId, status);
      res.status(201).json(result);
    }),
  );

  app.post(
    `${API_BASE_URL}/updateProblemReportHasBeenRead`,
    withAuth(['admin'], async (user, req, res) => {
      const { problemReportId, hasBeenRead } = req.body;
      await problemReportService.updateHasBeenRead(new ObjectId(problemReportId), hasBeenRead);
      res.status(201).send();
    }),
  );

  app.post(
    `${API_BASE_URL}/updateTreatment`,
    withAuth(['admin', 'annotator'], async (user, req, res) => {
      const { annotationsDiff, assignationId, documentId } = req.body;
      const settings = settingsLoader.getSettings();

      if (assignationId !== undefined) {
        const assignation = await fetchAssignationOwnedBy(user, new ObjectId(assignationId));
        res.status(201).json(await treatmentService.updateTreatment({ annotationsDiff, assignation, settings }));
        return;
      }

      // Without assignation, the treatment is the one of the admin for the document
      assertRole(user, ['admin']);
      if (documentId === undefined) {
        throw new HttpError(400, `assignationId or documentId is required`);
      }
      const result = await treatmentService.updateTreatmentForDocumentIdAndUserId(
        { annotationsDiff, documentId: new ObjectId(documentId), userId: user._id },
        settings,
      );
      res.status(201).json(result);
    }),
  );

  app.post(
    `${API_BASE_URL}/createPreAssignation`,
    withAuth(['admin'], async (user, req, res) => {
      const { userId, source, number } = req.body;
      await preAssignationService.createPreAssignation({
        userId: new ObjectId(userId),
        source,
        number,
      });
      res.status(201).send();
    }),
  );

  // ===================================================
  // SSO ENDPOINTS
  app.get(`${API_BASE_URL}/sso/metadata`, async (req, res) => {
    try {
      const xml = await ssoService.getMetadata();
      res.type('application/xml').send(xml);
    } catch (err) {
      res.status(500).send(`Metadata SAML protocol error ${err}`);
    }
  });

  app.get(`${API_BASE_URL}/sso/login`, async (req, res) => {
    try {
      const context = await ssoService.login();
      res.redirect(context);
    } catch (err) {
      logger.error({
        operations: ['other', 'buildApiSso.login'],
        path: './src/backend/api/buildApi.ts',
        message: `Login error: ${err}`,
        stack: err instanceof Error ? err.stack : undefined,
      });
      res.status(401).json({
        status: 401,
        message: err instanceof Error ? err.message : `${err}`,
      });
    }
  });

  app.get(`${API_BASE_URL}/sso/logout`, async (req, res) => {
    try {
      const context = await ssoService.logout();
      res.redirect(context);
    } catch (err) {
      logger.error({
        operations: ['other', 'buildApiSso.logout'],
        path: './src/backend/api/buildApi.ts',
        message: err instanceof Error ? err.message : `${err}`,
        stack: err instanceof Error ? err.stack : undefined,
      });
      res.status(500).json({
        status: 500,
        message: err instanceof Error ? err.message : `${err}`,
      });
    }
  });

  app.get(`${API_BASE_URL}/sso/whoami`, (req, res) => {
    const user = req.user ?? null;
    if (!user) {
      return res.status(401).send({ status: 401, message: `Token invalid or expired` });
    }
    res.type('application/json').send(user);
  });

  app.post(`${API_BASE_URL}/sso/acs`, async (req, res) => {
    try {
      const url = await ssoService.acs(req);
      res.redirect(url);
    } catch (err) {
      logger.error({
        operations: ['other', 'SSO acs'],
        path: './src/backend/api/buildApi.ts',
        message: `${err}`,
      });
      res.status(500);
      res.redirect(`${API_BASE_URL}/sso/logout`);
    }
  });

  if (['LOCAL', 'DEV'].includes(ENV)) {
    app.get(`${API_BASE_URL}/sso/dev-login`, async (req, res) => {
      const email = String(req.query.email || '');
      try {
        const user = await ssoService.getUserByEmail(email);
        if (!user) return res.status(404).send(`Utilisateur introuvable : ${email}`);
        const url = ssoService.setUserSessionAndReturnRedirectUrl(req, user, 'dev-session');
        res.redirect(url);
      } catch (err) {
        logger.error({
          operations: ['other', 'SSO Dev Login'],
          path: './src/backend/api/buildApi.ts',
          message: `${err}`,
          stack: err instanceof Error ? err.stack : undefined,
        });
        res.status(500).send(String(err));
      }
    });
  }
}

function withAuth(
  permissions: Array<userType['role']>,
  handler: (user: userType, req: Request, res: Response) => Promise<void>,
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const currentUser = req.user ?? null;
      if (!currentUser) {
        throw new HttpError(401, `user session has expired or is invalid`);
      }

      const resolvedUser: userType = {
        _id: new ObjectId(currentUser._id) as userType['_id'],
        name: currentUser.name,
        role: currentUser.role as 'admin' | 'annotator' | 'publicator' | 'scrutator',
        email: currentUser.email,
      };

      assertRole(resolvedUser, permissions);

      // Parse query parameters for GET requests (create a new parsed query object)
      if (req.method === 'GET' && Object.keys(req.query).length > 0) {
        const parsedQuery = parseQuery(req.query);
        // Override the query getter temporarily with parsed values
        Object.defineProperty(req, 'query', {
          value: parsedQuery,
          writable: false,
          configurable: true,
        });
      }

      await handler(resolvedUser, req, res);
    } catch (error) {
      handleError(error, res, next);
    }
  };
}

function assertRole(user: userType, roles: Array<userType['role']>) {
  if (!roles.includes(user.role)) {
    throw new HttpError(403, `The user ${user._id.toHexString()} with role "${user.role}" is not allowed`);
  }
}

async function assertDocumentIsAssignedTo(user: userType, documentId: ObjectId) {
  try {
    await assignationService.assertDocumentIsAssignatedToUser({ documentId, userId: user._id });
  } catch {
    throw new HttpError(403, `The document ${documentId.toHexString()} is not assigned to the user`);
  }
}

async function fetchAssignationOwnedBy(user: userType, assignationId: ObjectId) {
  const assignation = await assignationService.fetchAssignation(assignationId);
  if (!user._id.equals(assignation.userId)) {
    throw new HttpError(403, `The assignation ${assignationId.toHexString()} is not assigned to the user`);
  }
  return assignation;
}

function parseQuery(query: any): any {
  return mapValues(query, (queryValue) => {
    try {
      return JSON.parse(queryValue);
    } catch {
      return queryValue;
    }
  });
}

function handleError(error: any, res: Response, next: NextFunction) {
  logger.error({
    operations: ['other', 'apiError'],
    path: './src/backend/api/buildApi.ts',
    message: `${error}`,
    stack: error instanceof Error ? error.stack : undefined,
  });
  res.status(error.statusCode || 500);
  next(error);
}
