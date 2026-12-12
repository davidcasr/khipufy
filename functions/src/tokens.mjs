// GitHub tokens live in SSM Parameter Store, encrypted, one per workspace. Only these functions read them.
import { GetParameterCommand, PutParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { KnownError } from "./errors.mjs";

const ssm = new SSMClient({});
const parameter = (workspaceId) => `${process.env.TOKEN_PREFIX}/${workspaceId}`;

export const tokens = {
  async save(workspaceId, token) {
    await ssm.send(
      new PutParameterCommand({ Name: parameter(workspaceId), Value: token, Type: "SecureString", Overwrite: true }),
    );
  },
  async read(workspaceId) {
    try {
      const { Parameter } = await ssm.send(new GetParameterCommand({ Name: parameter(workspaceId), WithDecryption: true }));
      return Parameter.Value;
    } catch (error) {
      if (error.name === "ParameterNotFound") throw new KnownError("not_connected");
      throw error;
    }
  },
};
