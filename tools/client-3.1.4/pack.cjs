const fs = require('node:fs');
const assert = require('node:assert/strict');
const { M2dReader, M2dWriter } = require('maple2-file');
const { PackFileEntry } = require('maple2-file/dist/crypto/common/PackFileEntry');

const reader = new M2dReader('base/Xml.m2d');
const writer = M2dWriter.fromReader(reader);
writer.filePath = 'release/Data__Xml.m2d';
const existing = new Map(writer.files.map(entry => [entry.name, entry]));
const changes = JSON.parse(fs.readFileSync('patch/order.json', 'utf8'));
for (const { name, hash } of changes) {
  const data = fs.readFileSync('patch/' + name);
  const entry = existing.get(name);
  if (entry) {
    entry.setData(data);
  } else {
    const added = new PackFileEntry(writer.files.length + 1, hash, name, name, null, null, false);
    added.setData(data);
    writer.addEntry(added);
  }
}
writer.save();
