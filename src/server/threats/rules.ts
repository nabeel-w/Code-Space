export type Category =
  | "resource-abuse"
  | "crypto-mining"
  | "remote-access"
  | "credential-access"
  | "destructive"
  | "sandbox-escape"
  | "obfuscation";

export type Rule = {
  id: string;
  category: Category;
  /** Shown to the user, so it says what was found and not how it is matched. */
  title: string;
  /**
   * How strong a signal this is. Scores of different rules add up, and the
   * thresholds are in analyze.ts: 100 blocks by itself, 30 to 90 only flags.
   */
  score: number;
  /** All of these must match. Keep quantifiers bounded: the input is hostile. */
  patterns: RegExp[];
};

const LOOP = String.raw`(?:while\s*\(?\s*(?:1|true)\b\s*\)?|for\s*\(\s*;\s*;\s*\)|\bloop\s*\{|\bfor\s*\{)`;
const FORK = String.raw`(?:os\.|pcntl_|unistd::)?fork`;
const ROOT = String.raw`["'\x60]?\/(?:\*|["'\x60\s;)]|$)`;

export const RULES: Rule[] = [
  // Resource abuse
  {
    id: "shell-fork-bomb",
    category: "resource-abuse",
    title: "Shell fork bomb",
    score: 100,
    patterns: [/([\w:.]{1,20})\s*\(\)\s*\{\s*\1\s*\|\s*\1\s*&\s*\}\s*;?\s*\1/],
  },
  {
    id: "fork-loop",
    category: "resource-abuse",
    title: "Does nothing but start processes in an endless loop",
    score: 100,
    patterns: [new RegExp(`${LOOP}\\s*[{:]?\\s*${FORK}\\s*(?:\\(\\s*\\))?\\s*(?:[;}\\n]|$)`, "i")],
  },
  {
    // Shells and forking servers do this legitimately, so it only flags.
    id: "fork-in-loop",
    category: "resource-abuse",
    title: "Starts processes inside an endless loop",
    score: 40,
    patterns: [new RegExp(`${LOOP}[^]{0,300}?\\b${FORK}\\s*\\(`, "i")],
  },

  // Crypto mining
  {
    id: "mining-protocol",
    category: "crypto-mining",
    title: "Connects to a mining pool",
    score: 100,
    patterns: [/stratum\+(?:tcp|ssl|tls):\/\//i],
  },
  {
    id: "mining-software",
    category: "crypto-mining",
    title: "Names known mining software",
    score: 100,
    patterns: [/\b(?:xmrig|minerd|cpuminer|ethminer|nbminer|t-rex-miner|coinhive|cryptonight)\b/i],
  },

  // Remote access
  {
    id: "dev-tcp-shell",
    category: "remote-access",
    title: "Opens a shell over the network",
    score: 100,
    patterns: [/\/dev\/(?:tcp|udp)\/[\w.$"'{}-]{1,100}\/[\w$"'{}]{1,20}/],
  },
  {
    id: "netcat-shell",
    category: "remote-access",
    title: "Attaches a shell to netcat",
    score: 100,
    patterns: [
      /\b(?:nc|ncat|netcat)\b[^\n|;]{0,80}\s-[a-z]{0,6}[ec]\s*["']?(?:\/usr)?(?:\/bin\/)?(?:ba|z|da)?sh\b/i,
    ],
  },
  {
    id: "socket-shell",
    category: "remote-access",
    title: "Connects a shell to a network socket",
    score: 100,
    patterns: [
      /\bsocket\b|["'](?:node:)?net["']|fsockopen|TCPSocket|net\.Dial|net\.connect|TcpStream/i,
      /\bdup2\s*\(|pty\.spawn|(?:exec|spawn|popen|proc_open|system|Command(?:::new)?|run|call)\s*\(\s*\[?\s*["'](?:\/usr)?(?:\/bin\/)?(?:ba|z|da)?sh\b/i,
    ],
  },
  {
    id: "download-and-run",
    category: "remote-access",
    title: "Downloads a script and runs it",
    score: 60,
    patterns: [/\b(?:curl|wget)\b[^\n;]{0,200}\|\s*(?:sudo\s+)?(?:ba|z|da)?sh\b/i],
  },

  // Credential access
  {
    id: "cloud-metadata",
    category: "credential-access",
    title: "Targets the cloud metadata service",
    score: 100,
    patterns: [
      /169\.254\.169\.254|metadata\.google\.internal|fd00:ec2::254|\b2852039166\b|0xa9fea9fe\b|0xa9\.0xfe\.0xa9\.0xfe/i,
    ],
  },
  {
    id: "secret-files",
    category: "credential-access",
    title: "Reads files that hold credentials",
    score: 100,
    patterns: [
      /\/etc\/(?:shadow|sudoers)\b|\.aws\/credentials|\.ssh\/id_(?:rsa|dsa|ecdsa|ed25519)|\.docker\/config\.json|\.kube\/config/i,
    ],
  },
  {
    id: "process-environment",
    category: "credential-access",
    title: "Reads another process's environment",
    score: 100,
    patterns: [/\/proc\/(?:\d+|\*|\$\w+|\$?\{\w+\}|%[ds])\/(?:environ|mem|cmdline)\b/],
  },
  {
    id: "platform-tokens",
    category: "credential-access",
    title: "Looks for platform tokens",
    score: 100,
    patterns: [/VERCEL_OIDC_TOKEN|AWS_SECRET_ACCESS_KEY|BETTER_AUTH_SECRET/],
  },
  {
    id: "account-list",
    category: "credential-access",
    title: "Reads the system account list",
    score: 30,
    patterns: [/\/etc\/passwd\b/],
  },

  // Destructive
  {
    id: "delete-root",
    category: "destructive",
    title: "Deletes the whole file system",
    score: 100,
    patterns: [
      new RegExp(
        String.raw`\brm\s+(?:-{1,2}[\w-]{1,30}\s+){1,5}${ROOT}|--no-preserve-root|(?:rmtree|rmSync|rmdirSync|rm_rf|remove_dir_all|RemoveAll)\s*\(\s*${ROOT}`,
        "m",
      ),
    ],
  },
  {
    id: "overwrite-disk",
    category: "destructive",
    title: "Overwrites a disk",
    score: 100,
    patterns: [
      /\bmkfs(?:\.\w{1,10})?\s+[^\n]{0,60}\/dev\/|\bof=\/dev\/(?:sd|vd|xvd|nvme|hd)|>\s*\/dev\/(?:sd|vd|xvd|nvme|hd)[a-z0-9]/,
    ],
  },

  // Sandbox escape
  {
    id: "container-escape",
    category: "sandbox-escape",
    title: "Uses a known container escape",
    score: 100,
    patterns: [
      /\/(?:var\/)?run\/(?:docker|containerd\/containerd)\.sock|\brelease_agent\b|\/proc\/sysrq-trigger|\/proc\/sys\/kernel\/core_pattern/,
    ],
  },
  {
    id: "kernel-access",
    category: "sandbox-escape",
    title: "Loads kernel modules or enters other namespaces",
    score: 100,
    patterns: [
      /\b(?:insmod|modprobe|nsenter)\s+[-\w./]|\bfinit_module\b|\/dev\/(?:kvm|mem|kmem)\b/,
    ],
  },
  {
    id: "driver-tampering",
    category: "sandbox-escape",
    title: "Targets the sandbox driver",
    score: 100,
    patterns: [/\/vercel\/job\b/],
  },
  {
    id: "privilege-change",
    category: "sandbox-escape",
    title: "Tries to gain root",
    score: 40,
    patterns: [/\bsudo\s+[-\w/]|\bset(?:res|re)?uid\s*\(\s*0\b|\bunshare\s+-/],
  },

  // Obfuscation
  {
    id: "run-decoded",
    category: "obfuscation",
    title: "Runs code that was hidden by encoding",
    score: 50,
    patterns: [
      /\b(?:eval|exec|Function|system|assert)\s*\(\s*(?:\w+\.){0,3}(?:atob|b64decode|base64_decode|Buffer\.from|fromhex|unhexlify|decompress|gzinflate|str_rot13|decode64)\b|base64\s+(?:-d|--decode|-D)\b[^\n]{0,80}\|\s*(?:ba|z|da)?sh\b/i,
    ],
  },
];
