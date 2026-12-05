import type { Request, Response } from 'express';
import type { DemoService } from './demo.service.js';

export class DemoController {
  constructor(private readonly service: DemoService) {}

  accounts = async (_req: Request, res: Response): Promise<void> => {
    res.json(await this.service.listAccounts());
  };
}
