import type { AtsSource, BoardSource, Job } from "../types";
import { ashby } from "./ashby";
import { lever } from "./lever";
import { greenhouse } from "./greenhouse";
import { smartrecruiters } from "./smartrecruiters";
import { workable } from "./workable";
import { bamboohr } from "./bamboohr";
import { workday } from "./workday";
import { remotive } from "./remotive";
import { remoteok } from "./remoteok";
import { arbeitnow } from "./arbeitnow";
import { jobicy } from "./jobicy";
import { hnhiring } from "./hnhiring";
import { fetchDou } from "./dou";
import { fetchDjinni } from "./djinni";

export const ATS: Record<AtsSource, (slug: string) => Promise<Job[]>> = {
  ashby,
  lever,
  greenhouse,
  smartrecruiters,
  workable,
  bamboohr,
  workday,
};

export const BOARDS: Record<BoardSource, () => Promise<Job[]>> = {
  remotive,
  remoteok,
  arbeitnow,
  jobicy,
  hnhiring,
  dou: fetchDou,
  djinni: fetchDjinni,
};
