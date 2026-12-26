import { getLanguage, LANGUAGES, type LanguageId } from "./languages";
import { isTemplate, labelOf, type ProjectKind } from "./project";
import { TEMPLATES, type TemplateId } from "./templates";

type Page = {
  /** Version in the sandbox image. Update it when the snapshots are rebuilt. */
  version: string;
  /** Says what the page is, in one or two sentences that make sense on their own. */
  summary: string;
  /** Facts about how it runs here. */
  facts: string[];
};
/** The output is checked by engine.sandbox.ts, which runs every example. */
type LanguagePage = Page & { example: { about: string; code: string; output: string } };

const LANGUAGE_PAGES: Record<LanguageId, LanguagePage> = {
  javascript: {
    version: "Node.js 26",
    summary:
      "Run JavaScript online with Node.js 26. Your program gets the full Node.js standard library, so you can use files, streams and worker threads, which a browser tab does not allow.",
    facts: [
      "Runs with node main.js",
      "The built-in modules work with both require() and import",
      "npm packages cannot be installed, because the sandbox has no network",
    ],
    example: {
      about: "Group words by their sorted letters to find anagrams.",
      code: `const words = ["listen", "silent", "enlist", "google", "banana"];

const groups = Map.groupBy(words, (word) => [...word].sort().join(""));

for (const group of groups.values()) {
  if (group.length > 1) console.log(group.join(" = "));
}
`,
      output: "listen = silent = enlist\n",
    },
  },
  typescript: {
    version: "TypeScript 7.1",
    summary:
      "Compile and run TypeScript online. The compiler checks your types in strict mode first, and your program only runs when there are no type errors.",
    facts: [
      "Compiled with tsc in strict mode, targeting ES2024",
      "Runs on Node.js 26, with types for its standard library",
      "Enums and namespaces work, because your code is compiled and not only stripped of types",
    ],
    example: {
      about: "A discriminated union. Remove a case, and the compiler refuses to run it.",
      code: `type Shape =
  | { kind: "circle"; radius: number }
  | { kind: "square"; side: number };

function area(shape: Shape): number {
  switch (shape.kind) {
    case "circle":
      return Math.PI * shape.radius ** 2;
    case "square":
      return shape.side ** 2;
  }
}

console.log(area({ kind: "circle", radius: 2 }).toFixed(2));
console.log(area({ kind: "square", side: 3 }).toFixed(2));
`,
      output: "12.57\n9.00\n",
    },
  },
  python: {
    version: "Python 3.14",
    summary:
      "Run Python 3.14 online without installing anything. Programs can read standard input, take command-line arguments and use the whole standard library.",
    facts: [
      "Runs with python3 main.py",
      "Your program can write files, which are deleted when the run ends",
      "Packages from PyPI, such as NumPy, are not installed",
    ],
    example: {
      about: "Count the most common words in a text.",
      code: `from collections import Counter

text = "the quick fox and the lazy dog and the cat"

for word, count in Counter(text.split()).most_common(2):
    print(f"{word:<5}{'#' * count}")
`,
      output: "the  ###\nand  ##\n",
    },
  },
  c: {
    version: "GCC 15",
    summary:
      "Compile and run C online with GCC 15. Compiler warnings are always on and shown next to your output, and a crash tells you which signal ended the program.",
    facts: [
      "Compiled with gcc -O1 -Wall, and linked with the math library",
      "A segmentation fault is reported as SIGSEGV",
      "Compile errors are shown separately from runtime errors",
    ],
    example: {
      about: "Reverse a string in place with two pointers.",
      code: `#include <stdio.h>
#include <string.h>

int main(void) {
  char text[] = "stressed";

  for (char *a = text, *b = text + strlen(text) - 1; a < b; a++, b--) {
    char swap = *a;
    *a = *b;
    *b = swap;
  }

  puts(text);
  return 0;
}
`,
      output: "desserts\n",
    },
  },
  cpp: {
    version: "GCC 15",
    summary:
      "Compile and run modern C++ online with GCC 15 and the full standard library, including ranges and algorithms.",
    facts: [
      "Compiled with g++ -O1 -Wall",
      "Compiler errors are shown in full, up to 64 KB",
      "An uncaught exception is reported as SIGABRT",
    ],
    example: {
      about: "Sort and remove duplicates with the standard algorithms.",
      code: `#include <algorithm>
#include <iostream>
#include <vector>

int main() {
  std::vector<int> numbers{5, 3, 8, 3, 1, 5};

  std::ranges::sort(numbers);
  auto repeated = std::ranges::unique(numbers);
  numbers.erase(repeated.begin(), repeated.end());

  for (int number : numbers) std::cout << number << ' ';
  std::cout << '\\n';
}
`,
      output: "1 3 5 8 \n",
    },
  },
  php: {
    version: "PHP 8.5",
    summary:
      "Run PHP 8.5 scripts online from the command line, with standard input and arguments. Useful for trying a function without setting up a web server.",
    facts: [
      "Runs with php main.php, so start your file with <?php",
      "Arguments are in $argv, and input is in STDIN",
      "There is no web server or database",
    ],
    example: {
      about: "Filter and total a list of orders.",
      code: `<?php
$orders = [
    ['item' => 'keyboard', 'price' => 80],
    ['item' => 'cable', 'price' => 5],
    ['item' => 'screen', 'price' => 240],
];

$large = array_filter($orders, fn($order) => $order['price'] > 50);

echo implode(', ', array_column($large, 'item')), PHP_EOL;
echo 'Total: ', array_sum(array_column($large, 'price')), PHP_EOL;
`,
      output: "keyboard, screen\nTotal: 320\n",
    },
  },
  go: {
    version: "Go 1.26",
    summary:
      "Run Go 1.26 online with the full standard library, which is compiled ahead of time in the sandbox, so your program does not have to wait for it.",
    facts: [
      "Compiled before it runs, with compile errors shown separately",
      "Goroutines and channels work as they do on your machine",
      "Third-party modules cannot be downloaded",
    ],
    example: {
      about: "Square numbers in parallel, and keep the results in order.",
      code: `package main

import (
	"fmt"
	"sync"
)

func main() {
	results := make([]int, 5)
	var group sync.WaitGroup

	for i := range results {
		group.Go(func() { results[i] = i * i })
	}

	group.Wait()
	fmt.Println(results)
}
`,
      output: "[0 1 4 9 16]\n",
    },
  },
  rust: {
    version: "Rust 1.93",
    summary:
      "Compile and run Rust 1.93 online. The borrow checker's full messages are shown, which makes it a quick way to learn why a program does not compile.",
    facts: [
      "Compiled with rustc as a single file",
      "The standard library is available, and crates are not",
      "A panic is reported with exit code 101",
    ],
    example: {
      about: "Parse numbers, and count the ones that are invalid.",
      code: `fn main() {
    let (good, bad): (Vec<_>, Vec<_>) = "4 8 fifteen 16"
        .split(' ')
        .map(|word| word.parse::<i32>())
        .partition(Result::is_ok);

    let sum: i32 = good.into_iter().flatten().sum();
    println!("sum {sum}, {} invalid", bad.len());
}
`,
      output: "sum 28, 1 invalid\n",
    },
  },
  java: {
    version: "Java 25",
    summary:
      "Run Java 25 online with OpenJDK. A program can be as short as a main method, without a class around it.",
    facts: [
      "Runs with OpenJDK 25, a long-term support release",
      "Records, sealed types and pattern matching are available",
      "The whole JDK can be used, and Maven packages cannot",
    ],
    example: {
      about: "Match on record types to evaluate an expression.",
      code: `sealed interface Expression permits Number, Sum {}
record Number(int value) implements Expression {}
record Sum(Expression left, Expression right) implements Expression {}

int evaluate(Expression expression) {
    return switch (expression) {
        case Number(int value) -> value;
        case Sum(var left, var right) -> evaluate(left) + evaluate(right);
    };
}

void main() {
    IO.println(evaluate(new Sum(new Number(40), new Number(2))));
}
`,
      output: "42\n",
    },
  },
  ruby: {
    version: "Ruby 3.3",
    summary:
      "Run Ruby 3.3 online with its standard library. Useful for trying out blocks and enumerables, or for a quick script.",
    facts: [
      "Runs with ruby main.rb",
      "Reads standard input with $stdin, and arguments from ARGV",
      "Gems cannot be installed, because the sandbox has no network",
    ],
    example: {
      about: "Chain enumerables to turn a sentence into a tally.",
      code: `tally = "to be or not to be"
  .split
  .tally
  .sort_by { |word, count| [-count, word] }

tally.each { |word, count| puts "#{count} #{word}" }
`,
      output: "2 be\n2 to\n1 not\n1 or\n",
    },
  },
  bash: {
    version: "Bash 5.3",
    summary:
      "Run Bash scripts online in a real Linux sandbox, where a mistake with rm cannot cost you anything. For an interactive shell, use the terminal in the workspace.",
    facts: [
      "Runs on Ubuntu, with the usual text tools such as grep, sed and awk",
      "Your script can only write to its own folder and /tmp",
      "Downloads and sudo are blocked",
    ],
    example: {
      about: "Find the highest score in each line.",
      code: `while read -r name scores; do
  best=$(tr ' ' '\\n' <<< "$scores" | sort -n | tail -1)
  echo "$name: $best"
done << 'END'
ada 12 40 31
linus 7 22 19
END
`,
      output: "ada: 40\nlinus: 22\n",
    },
  },
};

const TEMPLATE_PAGES: Record<TemplateId, Page> = {
  react: {
    version: "React 19",
    summary:
      "Build a React 19 app in the browser with a real Vite dev server behind it. Edits show up in the live preview as you type, and your components keep their state.",
    facts: [
      "React 19 with TypeScript syntax, on Vite 8",
      "Add your own components and stylesheets, up to 20 files",
      "Messages and errors from your app appear in the console under the preview",
    ],
  },
  tanstack: {
    version: "TanStack Router 1 and Query 5",
    summary:
      "Try TanStack Router and TanStack Query in a running React app, without setting up a project. The template has working routes and a cached query, ready to change.",
    facts: [
      "React 19, TanStack Router 1 and TanStack Query 5, on Vite 8",
      "Navigation and cached data work as they do in a deployed app",
      "The dev server has no network, but your page can call public APIs from your browser",
    ],
  },
  nextjs: {
    version: "Next.js 16",
    summary:
      "Run a full Next.js 16 app online, including its server. Server Components, route handlers and hot reload work, because each preview is a real Next.js dev server in its own microVM.",
    facts: [
      "Next.js 16 with the App Router and React 19",
      "Server Components and route handlers run inside the sandbox",
      "Your environment variables are available to server code",
    ],
  },
};

/** Every language and framework with a page, frameworks first. */
export const PAGE_KINDS: ProjectKind[] = [
  ...TEMPLATES.map(({ id }) => id),
  ...LANGUAGES.map(({ id }) => id),
];

export const pagePath = (kind: ProjectKind) => `/run/${kind}` as const;

export function pageOf(kind: ProjectKind) {
  const label = labelOf(kind);
  if (isTemplate(kind)) {
    const heading = `${label} playground with a live preview`;
    return { ...TEMPLATE_PAGES[kind], label, heading, example: null };
  }
  const heading = getLanguage(kind).compile ? `Online ${label} compiler` : `Run ${label} online`;
  return { ...LANGUAGE_PAGES[kind], label, heading };
}
