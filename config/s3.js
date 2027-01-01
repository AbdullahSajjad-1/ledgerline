// Stores receipts in a private S3 bucket. Off unless S3_BUCKET is set, so laptops and CI
// need no AWS account. There are no keys here: on AWS, the SDK uses the server's own role.
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');

const Bucket = process.env.S3_BUCKET;
const s3 = Bucket ? new S3Client({ region: process.env.AWS_REGION }) : null;

// The name comes from the transaction's id, never from the user, so nobody can ask for
// another file in the bucket
const Key = id => `receipts/${id}`;

exports.enabled = () => s3 !== null;

exports.saveReceipt = (id, file, type) =>
  s3.send(new PutObjectCommand({ Bucket, Key: Key(id), Body: file, ContentType: type }));

// Returns null if the file is gone. The bucket deletes old receipts by itself.
exports.readReceipt = async id => {
  try {
    const { Body } = await s3.send(new GetObjectCommand({ Bucket, Key: Key(id) }));

    return Buffer.from(await Body.transformToByteArray());
  } catch (err) {
    if(err.name === 'NoSuchKey') return null;
    throw err;
  }
};

exports.deleteReceipt = id => s3.send(new DeleteObjectCommand({ Bucket, Key: Key(id) }));
