export class WrapperError extends Error {
    statusCode;
    constructor(message, statusCode = 500) {
        super(message);
        this.name = "WrapperError";
        this.statusCode = statusCode;
    }
}
//# sourceMappingURL=types.js.map