import "dotenv/config";
import type { WrapperRequest, WrapperError as WrapperErrorType } from "../types.js";
export declare class WrapperError extends Error implements WrapperErrorType {
    statusCode: number;
    constructor(message: string, statusCode?: number);
}
export declare function callWrapper(body: WrapperRequest): Promise<string | unknown>;
export declare function fetchWrapperModels(): Promise<string[] | null>;
//# sourceMappingURL=wrapperClient.d.ts.map