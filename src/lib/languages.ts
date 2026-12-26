/** A program and its arguments. `$ARGS` is replaced by the user's arguments. */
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
] as const satisfies readonly Language[];

export type LanguageId = (typeof LANGUAGES)[number]["id"];

export const LANGUAGE_IDS = LANGUAGES.map((language) => language.id) as [
  LanguageId,
  ...LanguageId[],
];

export function getLanguage(id: LanguageId): Language {
  return LANGUAGES.find((language) => language.id === id)!;
}
