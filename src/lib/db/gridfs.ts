import { Readable } from "node:stream";
import { GridFSBucket, type ObjectId } from "mongodb";
import { getDb } from "./client";

const bucket = async () =>
  new GridFSBucket(await getDb(), { bucketName: "photos" });

export async function savePhoto(
  data: Buffer,
  contentType: string,
): Promise<ObjectId> {
  const upload = (await bucket()).openUploadStream("photo", {
    metadata: { contentType },
  });
  await new Promise<void>((resolve, reject) => {
    Readable.from(data).pipe(upload).on("finish", resolve).on("error", reject);
  });
  return upload.id;
}

export async function readPhoto(
  id: ObjectId,
): Promise<{ data: Buffer; contentType: string } | null> {
  const b = await bucket();
  const [file] = await b.find({ _id: id }).limit(1).toArray();
  if (!file) return null;
  const chunks: Buffer[] = [];
  for await (const chunk of b.openDownloadStream(id))
    chunks.push(chunk as Buffer);
  return {
    data: Buffer.concat(chunks),
    contentType: String(file.metadata?.contentType ?? "image/jpeg"),
  };
}
