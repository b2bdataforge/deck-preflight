#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(process.cwd());
const BANNED_CONTENT_PATTERNS = [
  new RegExp(Buffer.from('c3BlY2lhbHNhdWNl', 'base64').toString('utf8'), 'i'),
  new RegExp(['polar', 'oat', ''].join('_'), 'i'),
  new RegExp(['polar', 'at', ''].join('_'), 'i'),
  new RegExp(['POLAR', 'ACCESS', 'TOKEN'].join('_')),
  new RegExp(`\\b${Buffer.from('c3RldmU=', 'base64').toString('utf8')}\\b`, 'i'),
];

const errors = [];

function checkText(label, content) {
  for (const re of BANNED_CONTENT_PATTERNS) {
    if (re.test(content)) {
      errors.push(`Forbidden pattern ${re} matched in ${label}`);
    }
  }
}

function scanDirectoryTree(dir, labelPrefix) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const rel = path.join(labelPrefix, entry.name);
    if (entry.name.startsWith('.env')) {
      errors.push(`Forbidden .env file found in artifact: ${rel}`);
      continue;
    }
    if (entry.isDirectory()) {
      scanDirectoryTree(abs, rel);
    } else if (entry.isFile()) {
      if (/\.(png|jpg|jpeg|ico|woff2?|ttf|bin)$/i.test(entry.name)) continue;
      const content = fs.readFileSync(abs, 'utf8');
      checkText(rel, content);
    }
  }
}

// 1. Check git tracked files & git log metadata
try {
  const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' })
    .split(/\r?\n/)
    .filter(Boolean);

  for (const f of tracked) {
    if (path.basename(f).startsWith('.env')) {
      errors.push(`Tracked .env file in git: ${f}`);
      continue;
    }
    if (/\.(png|jpg|jpeg|ico|woff2?|ttf|bin)$/i.test(f)) continue;
    const abs = path.join(ROOT, f);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      checkText(`git:${f}`, fs.readFileSync(abs, 'utf8'));
    }
  }

  const hasCommits = (() => {
    try {
      execFileSync('git', ['rev-parse', '--verify', 'HEAD'], { cwd: ROOT, stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  })();

  if (hasCommits) {
    const logMeta = execFileSync('git', ['log', '--all', '--format=%an <%ae> | %cn <%ce> | %s'], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    for (const line of logMeta.split(/\r?\n/).filter(Boolean)) {
      if (!line.startsWith('b2bdataforge <b2bdataforge@gmail.com>')) {
        errors.push(`Unexpected git commit author/email: ${line}`);
      }
      checkText('git-log', line);
    }
  }
} catch (err) {
  errors.push(`Git inspection failed: ${err.message}`);
}

// 2. Check packaged .tgz tarball(s) in release-artifacts/ or packages/cli/
const artifactsDir = path.join(ROOT, 'release-artifacts');
if (!fs.existsSync(artifactsDir)) {
  errors.push('release-artifacts/ directory does not exist');
} else {
  const files = fs.readdirSync(artifactsDir);
  const tgzFiles = files.filter((f) => f.endsWith('.tgz'));
  const zipFiles = files.filter((f) => f.endsWith('.zip'));

  if (tgzFiles.length === 0) errors.push('No .tgz CLI package found in release-artifacts/');
  if (zipFiles.length === 0) errors.push('No .zip Godot addon archive found in release-artifacts/');

  for (const tgz of tgzFiles) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-tgz-'));
    try {
      execFileSync('tar', ['-xzf', path.join(artifactsDir, tgz), '-C', tmp]);
      scanDirectoryTree(tmp, `tgz:${tgz}`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }

  for (const zip of zipFiles) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-zip-'));
    try {
      execFileSync('unzip', ['-q', path.join(artifactsDir, zip), '-d', tmp]);
      scanDirectoryTree(tmp, `zip:${zip}`);
      // Verify Godot AssetLib structure
      const required = [
        'addons/deck_preflight/plugin.cfg',
        'addons/deck_preflight/plugin.gd',
        'addons/deck_preflight/icon.png',
        'LICENSE',
        'README.md',
      ];
      for (const req of required) {
        if (!fs.existsSync(path.join(tmp, req))) {
          errors.push(`Missing required AssetLib file in ${zip}: ${req}`);
        }
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
}

if (errors.length > 0) {
  console.error('ARTIFACT VERIFICATION FAILED:');
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log('PASS: Zero-leak artifact guard verified git, .tgz, and .zip with 0 violations.');
