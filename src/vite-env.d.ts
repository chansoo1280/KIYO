/// <reference types="vite/client" />

declare module "*.svg?react" {
  import type { FC, SVGProps } from "react";
  const ReactComponent: FC<SVGProps<SVGSVGElement>>;
  export default ReactComponent;
}

declare module "virtual:oss-licenses" {
  import type { OssLicenseData } from "@/models/ossLicense";
  const data: OssLicenseData;
  export default data;
}
