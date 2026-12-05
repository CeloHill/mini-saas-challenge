import type { Types } from 'mongoose';
import { isObjectIdString } from '../../shared/validation.js';
import { CompanyModel, type Company } from './company.model.js';

export interface CompanyView {
  id: string;
  name: string;
  inviteCode?: string;
}

type LeanCompany = Pick<Company, 'name'> & Partial<Pick<Company, 'inviteCode'>> & { _id: Types.ObjectId };

function toView(doc: LeanCompany, withInviteCode: boolean): CompanyView {
  return {
    id: doc._id.toHexString(),
    name: doc.name,
    ...(withInviteCode && doc.inviteCode ? { inviteCode: doc.inviteCode } : {}),
  };
}

export class CompanyRepository {
  async create(data: { name: string; slug: string; inviteCode: string }): Promise<CompanyView> {
    const doc = await CompanyModel.create(data);
    return toView(doc.toObject(), true);
  }

  async findById(id: string, options: { withInviteCode?: boolean } = {}): Promise<CompanyView | null> {
    if (!isObjectIdString(id)) return null;
    const withInviteCode = options.withInviteCode ?? false;
    const query = CompanyModel.findById(id);
    if (withInviteCode) query.select('+inviteCode');
    const doc = await query.lean<LeanCompany>();
    return doc ? toView(doc, withInviteCode) : null;
  }

  async findByInviteCode(inviteCode: string): Promise<CompanyView | null> {
    const doc = await CompanyModel.findOne({ inviteCode }).lean<LeanCompany>();
    return doc ? toView(doc, false) : null;
  }

  async deleteById(id: string): Promise<void> {
    await CompanyModel.deleteOne({ _id: id });
  }
}
