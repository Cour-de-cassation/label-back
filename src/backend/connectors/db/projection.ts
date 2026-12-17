import { Document } from 'mongodb';

export function buildProjection<T>(fields: Array<keyof T>) {
  return Object.fromEntries(fields.map((field) => [field, 1])) as Record<keyof T, 1>;
}

/** Users whose `_id` matches `localField`, restricted to the given projection */
export function lookupUsers({
  localField,
  as,
  projection,
}: {
  localField: string;
  as: string;
  projection: Record<string, 0 | 1>;
}): Document {
  return { $lookup: { from: 'users', localField, foreignField: '_id', as, pipeline: [{ $project: projection }] } };
}

/** First item of `arrayExpression` whose `_id` equals `idExpression` (missing if none) */
export function findById(arrayExpression: unknown, idExpression: unknown, as = 'item') {
  return { $first: { $filter: { input: arrayExpression, as, cond: { $eq: [`$$${as}._id`, idExpression] } } } };
}
