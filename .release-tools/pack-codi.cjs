const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { M2dReader, M2dWriter } = require('maple2-file');

const [command, oldData, newData] = process.argv.slice(2);
const flags = ['EnableCustomColor', 'Skin2tab', 'FreeSkin2tab'];
const original = new M2dReader(oldData);
const targets = original.files.filter(entry => /^(?:(?:data\/)?xml\/)?table\/feature\.xml$/i.test(entry.name.replaceAll('\\', '/')));
assert.equal(targets.length, 1, 'Expected a unique feature table');
const target = targets[0];
const originalXml = original.getBytes(target).getBuffer().toString('utf8');
let updatedXml = originalXml;
for (const flag of flags) {
    const pattern = new RegExp(`(<feature\\s+name="${flag}"[^>]*?\\bNA=")[0-9]+(")`, 'g');
    assert.equal([...updatedXml.matchAll(pattern)].length, 1, flag);
    updatedXml = updatedXml.replace(pattern, (_whole, prefix, suffix) => `${prefix}1${suffix}`);
}

if (command === 'pack') {
    const writer = M2dWriter.fromReader(original);
    writer.filePath = newData;
    writer.files.find(entry => entry.name === target.name).setData(updatedXml);
    writer.save();
} else {
    assert.equal(command, 'verify');
    const rebuilt = new M2dReader(newData);
    assert.equal(rebuilt.packVersion, original.packVersion);
    assert.equal(rebuilt.files.length, original.files.length);
    function encodedEntry(reader, entry) {
        const header = entry.fileHeader;
        const bytes = Buffer.alloc(header.encodedFileSize);
        assert.equal(fs.readSync(reader.fileDescriptor, bytes, 0, bytes.length, Number(header.offset)), bytes.length, entry.name);
        return bytes;
    }
    for (const [index, entry] of original.files.entries()) {
        const updated = rebuilt.files[index];
        assert.equal(updated.name, entry.name);
        if (entry === target) {
            assert.equal(rebuilt.getBytes(updated).getBuffer().toString('utf8'), updatedXml);
        } else {
            assert(encodedEntry(original, entry).equals(encodedEntry(rebuilt, updated)), entry.name);
            assert.equal(updated.fileHeader.fileSize, entry.fileHeader.fileSize, entry.name);
            assert.equal(updated.fileHeader.compressedFileSize, entry.fileHeader.compressedFileSize, entry.name);
            assert.equal(updated.fileHeader.bufferFlag.value, entry.fileHeader.bufferFlag.value, entry.name);
        }
    }
    console.log(`Verified ${rebuilt.files.length} entries, with only ${target.name} updated.`);
    console.log(`Feature table SHA-256 ${createHash('sha256').update(updatedXml).digest('hex')}.`);
    fs.closeSync(rebuilt.fileDescriptor);
}
fs.closeSync(original.fileDescriptor);
