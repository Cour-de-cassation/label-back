import { Filter, ObjectId } from 'mongodb';
import { userType } from '@src/core';
import { mongo } from '../../utils';
import { buildProjection } from './projection';

const users = () => mongo.getDb().collection<userType>('users');

export async function ensureUsersIndexes() {
  await users().createIndex({ email: 1 }, { unique: true });
}

export async function insertUser(user: userType) {
  await users().insertOne(user);
}

export async function findUsers(filter?: Filter<userType>): Promise<userType[]>;
export async function findUsers<K extends keyof userType>(
  filter: Filter<userType>,
  options: { projection: K[] },
): Promise<Pick<userType, K | '_id'>[]>;
export async function findUsers(
  filter: Filter<userType> = {},
  { projection }: { projection?: Array<keyof userType> } = {},
) {
  return users()
    .find(filter, projection ? { projection: buildProjection(projection) } : {})
    .toArray();
}

export async function findUser(filter: Filter<userType>) {
  return users().findOne(filter);
}

export async function updateUserById(_id: ObjectId, fields: Partial<userType>) {
  await users().updateOne({ _id }, { $set: fields });
}
