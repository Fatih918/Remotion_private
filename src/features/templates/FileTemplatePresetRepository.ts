import { randomUUID } from "node:crypto";
import { lstat, mkdir, opendir, readFile, rename, rm, writeFile, link } from "node:fs/promises";
import path from "node:path";
import { templatePresetSchema, type TemplatePreset } from "./schema";

export class FileTemplatePresetRepository {
  private readonly directory: string;

  constructor(directory: string) {
    this.directory = path.resolve(directory);
  }

  private async ensureDirectory(): Promise<void> {
    await mkdir(this.directory, { recursive: true });
    const info = await lstat(this.directory);
    if (!info.isDirectory() || info.isSymbolicLink()) {
      throw new Error("Template preset directory must be a real directory.");
    }
  }

  private filePath(id: string): string {
    const validated = templatePresetSchema.shape.id.parse(id);
    return path.join(this.directory, `${validated}.json`);
  }

  private async read(filePath: string): Promise<TemplatePreset> {
    const info = await lstat(filePath);
    if (!info.isFile() || info.isSymbolicLink()) throw new Error("Preset entries must be regular files.");
    const preset = templatePresetSchema.parse(JSON.parse(await readFile(filePath, "utf8")));
    if (path.basename(filePath) !== `${preset.id}.json`) throw new Error("Preset filename does not match its ID.");
    return preset;
  }

  async create(input: TemplatePreset): Promise<TemplatePreset> {
    const preset = templatePresetSchema.parse(input);
    await this.ensureDirectory();
    const destination = this.filePath(preset.id);
    const temporary = path.join(this.directory, `.${preset.id}.${randomUUID()}.tmp`);
    await writeFile(temporary, `${JSON.stringify(preset, null, 2)}\\n`, { flag: "wx" });
    try {
      await link(temporary, destination);
      await rm(temporary, { force: true });
    } catch (error) {
      await rm(temporary, { force: true });
      const wrappedError = new Error(`Template preset "${preset.id}" already exists or cannot be created.`);
      (wrappedError as Error & { cause?: unknown }).cause = error;
      throw wrappedError;
    }
    return preset;
  }

  async getById(id: string): Promise<TemplatePreset | null> {
    await this.ensureDirectory();
    try { return await this.read(this.filePath(id)); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async list(): Promise<TemplatePreset[]> {
    await this.ensureDirectory();
    const presets: TemplatePreset[] = [];
    const directory = await opendir(this.directory);
    for await (const entry of directory) {
      if (entry.name.endsWith(".json")) presets.push(await this.read(path.join(this.directory, entry.name)));
    }
    return presets.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  }

  async update(input: TemplatePreset): Promise<TemplatePreset> {
    const preset = templatePresetSchema.parse(input);
    await this.ensureDirectory();
    const destination = this.filePath(preset.id);
    const existing = await this.getById(preset.id);
    if (!existing) throw new Error(`Template preset "${preset.id}" does not exist.`);
    const temporary = path.join(this.directory, `.${preset.id}.${randomUUID()}.tmp`);
    await writeFile(temporary, `${JSON.stringify(preset, null, 2)}\\n`, { flag: "wx" });
    try { await rename(temporary, destination); }
    catch (error) { await rm(temporary, { force: true }); throw error; }
    return preset;
  }
}
