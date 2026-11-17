import type { BatchJobContext } from "./BatchWorker";

export type PipelineStage<TState = unknown> = {
  name: string;
  run(context: BatchJobContext, state: TState): Promise<TState>;
};

export type PipelineResult<TState> = {
  state: TState;
  completedStages: string[];
};

export class BatchPipeline<TState> {
  private readonly stages: PipelineStage<TState>[];

  constructor(stages: PipelineStage<TState>[]) {
    if (stages.length === 0) throw new Error("Batch pipeline requires at least one stage.");
    const names = new Set<string>();
    for (const stage of stages) {
      if (!stage.name.trim()) throw new Error("Batch pipeline stage names are required.");
      if (names.has(stage.name)) throw new Error(`Duplicate batch pipeline stage "${stage.name}".`);
      names.add(stage.name);
    }
    this.stages = [...stages];
  }

  async execute(context: BatchJobContext, initialState: TState): Promise<PipelineResult<TState>> {
    let state = initialState;
    const completedStages: string[] = [];

    for (let index = 0; index < this.stages.length; index += 1) {
      const stage = this.stages[index];
      context.throwIfCancelled();
      context.log("info", `Pipeline stage ${index + 1}/${this.stages.length}: ${stage.name}`);
      state = await stage.run(context, state);
      context.throwIfCancelled();
      completedStages.push(stage.name);
      context.reportProgress(Math.floor(((index + 1) / this.stages.length) * 100), `Completed stage: ${stage.name}`);
    }

    return { state, completedStages };
  }
}

export function createPipelineHandler<TState>(
  pipeline: BatchPipeline<TState>,
  createInitialState: (context: BatchJobContext) => Promise<TState> | TState,
): (context: BatchJobContext) => Promise<PipelineResult<TState>> {
  return async (context) => {
    const initialState = await createInitialState(context);
    return pipeline.execute(context, initialState);
  };
}
