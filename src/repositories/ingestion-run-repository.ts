export type IngestionRunStatus = 'running' | 'success' | 'partial' | 'failed';

export type IngestionRun = {
  id: string;
  status: IngestionRunStatus;
  startedAt: Date;
  finishedAt: Date | null;
  makesIngested: number;
  typesIngested: number;
  failedMakeIds: number[];
  errorMessage: string | null;
};

export type IngestionRunCompletion = {
  status: IngestionRunStatus;
  makesIngested: number;
  typesIngested: number;
  failedMakeIds: number[];
  errorMessage?: string | null;
};

export interface IngestionRunRepositoryInterface {
  start(): Promise<IngestionRun>;
  finish(id: string, result: IngestionRunCompletion): Promise<IngestionRun>;
  findLatest(): Promise<IngestionRun | null>;
}
