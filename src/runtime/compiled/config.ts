export type CompiledLanguage = 'java' | 'visual-basic';
export const COMPILED_LANGUAGES = {
  java: { title: 'Java Compiler', filename: 'Main.java', runtime: 'java', example: 'public class Main {\n    public static void main(String[] args) {\n        int total = 6 * 7;\n        System.out.println(total);\n    }\n}\n' },
  'visual-basic': { title: 'Visual Basic Compiler', filename: 'Program.vb', runtime: 'basic.net', example: 'Imports System\n\nModule Program\n    Sub Main()\n        Dim total As Integer = 6 * 7\n        Console.WriteLine(total)\n    End Sub\nEnd Module\n' },
} as const;
export const MAX_COMPILED_SOURCE = 32000;
export const MAX_COMPILED_INPUT = 8000;
export type CompilerStage = { output: string; code: number | null; signal: string | null };
export type CompilerResult = { compile?: CompilerStage; run?: CompilerStage; version: string };
export function isCompiledLanguage(value: unknown): value is CompiledLanguage {
  return value === 'java' || value === 'visual-basic';
}
