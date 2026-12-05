import type { Types } from 'mongoose';
import type { Role } from '../../shared/auth/auth-context.js';
import { isDuplicateKeyError } from '../../shared/errors/mongo-errors.js';
import { isObjectIdString } from '../../shared/validation.js';
import { EmailInUseError } from './user.errors.js';
import { UserModel, type User } from './user.model.js';

export interface UserRecord {
  id: string;
  companyId: string;
  name: string;
  email: string;
  role: Role;
  tokenVersion: number;
}

export interface UserWithPassword extends UserRecord {
  passwordHash: string;
}

type LeanUser = User & { _id: Types.ObjectId };

function toRecord(doc: LeanUser): UserRecord {
  return {
    id: doc._id.toHexString(),
    companyId: doc.companyId.toHexString(),
    name: doc.name,
    email: doc.email,
    role: doc.role,
    tokenVersion: doc.tokenVersion,
  };
}

export class UserRepository {
  async findById(id: string): Promise<UserRecord | null> {
    if (!isObjectIdString(id)) return null;
    const doc = await UserModel.findById(id).lean<LeanUser>();
    return doc ? toRecord(doc) : null;
  }

  async findByEmailWithPassword(email: string): Promise<UserWithPassword | null> {
    const doc = await UserModel.findOne({ email }).select('+passwordHash').lean<LeanUser>();
    return doc ? { ...toRecord(doc), passwordHash: doc.passwordHash } : null;
  }

  async existsByEmail(email: string): Promise<boolean> {
    return (await UserModel.exists({ email })) !== null;
  }

  async findExistingEmails(emails: string[]): Promise<string[]> {
    const docs = await UserModel.find({ email: { $in: emails } })
      .select('email')
      .lean<Array<Pick<LeanUser, 'email'>>>();
    return docs.map((doc) => doc.email);
  }

  async create(data: {
    companyId: string;
    name: string;
    email: string;
    passwordHash: string;
    role: Role;
  }): Promise<UserRecord> {
    try {
      const doc = await UserModel.create(data);
      return toRecord(doc.toObject());
    } catch (error) {
      // A concurrent registration can take the e-mail between the existence check and the insert.
      if (isDuplicateKeyError(error, 'email')) throw new EmailInUseError();
      throw error;
    }
  }

  async incrementTokenVersion(id: string): Promise<void> {
    await UserModel.updateOne({ _id: id }, { $inc: { tokenVersion: 1 } });
  }
}
