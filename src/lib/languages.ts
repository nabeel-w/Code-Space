/** A program and its arguments. The user's own arguments are added to `run`. */
type Command = readonly [string, ...string[]];

export type Language = {
  id: string;
  label: string;
  /** Name the source is saved under inside the sandbox. */
  file: string;
  /** Optional build step. A failure here is reported as a compile error. */
  compile?: Command;
  run: Command;
  starter: string;
};

const C_FLAGS = ["-O1", "-Wall", "-o", "main"] as const;

/** Adding a language takes one entry here, plus its toolchain in scripts/build-snapshot.mjs. */
export const LANGUAGES = [
  {
    id: "javascript",
    label: "JavaScript",
    file: "main.js",
    run: ["node", "main.js"],
    starter: 'console.log("Hello, world!");\n',
  },
  {
    id: "typescript",
    label: "TypeScript",
    file: "main.ts",
    // Type errors stop the run, as they would in a strict project.
    compile: [
      "tsc",
      ...["--strict", "--noEmitOnError", "--pretty", "false"],
      ...["--target", "es2024", "--module", "nodenext", "--moduleDetection", "force"],
      ...["--typeRoots", "/opt/toolchain/node_modules/@types", "--types", "node"],
      ...["--outDir", "out", "main.ts"],
    ],
    run: ["node", "out/main.js"],
    starter:
      'const greet = (name: string): string => `Hello, ${name}!`;\n\nconsole.log(greet("world"));\n',
  },
  {
    id: "python",
    label: "Python",
    file: "main.py",
    run: ["python3", "-u", "main.py"],
    starter: 'print("Hello, world!")\n',
  },
  {
    id: "c",
    label: "C",
    file: "main.c",
    compile: ["gcc", "main.c", ...C_FLAGS, "-lm"],
    run: ["./main"],
    starter: '#include <stdio.h>\n\nint main(void) {\n  puts("Hello, world!");\n  return 0;\n}\n',
  },
  {
    id: "cpp",
    label: "C++",
    file: "main.cpp",
    compile: ["g++", "-std=c++23", "main.cpp", ...C_FLAGS],
    run: ["./main"],
    starter:
      '#include <iostream>\n\nint main() {\n  std::cout << "Hello, world!\\n";\n  return 0;\n}\n',
  },
  {
    id: "php",
    label: "PHP",
    file: "main.php",
    run: ["php", "main.php"],
    starter: '<?php\n\necho "Hello, world!\\n";\n',
  },
  {
    id: "go",
    label: "Go",
    file: "main.go",
    compile: ["go", "build", "-o", "main", "main.go"],
    run: ["./main"],
    starter: 'package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("Hello, world!")\n}\n',
  },
  {
    id: "rust",
    label: "Rust",
    file: "main.rs",
    compile: ["rustc", "--edition", "2024", "-C", "opt-level=1", "main.rs"],
    run: ["./main"],
    starter: 'fn main() {\n    println!("Hello, world!");\n}\n',
  },
  {
    id: "java",
    label: "Java",
    file: "Main.java",
    compile: ["javac", "Main.java"],
    run: ["java", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1", "Main"],
    starter:
      'public class Main {\n  public static void main(String[] args) {\n    System.out.println("Hello, world!");\n  }\n}\n',
  },
  {
    id: "ruby",
    label: "Ruby",
    file: "main.rb",
    run: ["ruby", "main.rb"],
    starter: 'puts "Hello, world!"\n',
  },
  {
    id: "bash",
    label: "Bash",
    file: "main.sh",
    run: ["bash", "main.sh"],
    starter: 'echo "Hello, world!"\n',
  },
] as const satisfies readonly Language[];

export type LanguageId = (typeof LANGUAGES)[number]["id"];

export const LANGUAGE_IDS = LANGUAGES.map((language) => language.id) as [
  LanguageId,
  ...LanguageId[],
];

export function getLanguage(id: LanguageId): Language {
  return LANGUAGES.find((language) => language.id === id)!;
}
