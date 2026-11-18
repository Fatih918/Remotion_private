export type QualityCheckStatus = "passed" | "warning" | "failed";

export type QualityCheck = {
  id: string;
  status: QualityCheckStatus;
  message: string;
  actual?: string | number;
  expected?: string | number;
};

export type VideoQualityReport = {
  status: "passed" | "warning" | "failed";
  filePath: string;
  fileSizeBytes: number;
  checkedAt: string;
  checks: QualityCheck[];
};

export type VideoQualityOptions = {
  videoPath: string;
  propsPath?: string;
  ffprobePath?: string;
  expectedWidth?: number;
  expectedHeight?: number;
  expectedFps?: number;
  expectedVideoCodec?: "h264" | "hevc";
  durationToleranceSeconds?: number;
  runCommand?: (command: string, args: string[]) => Promise<string>;
};
