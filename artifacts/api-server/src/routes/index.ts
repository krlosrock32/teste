import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import dashboardRouter from "./dashboard";
import ordersRouter from "./orders";
import menuRouter from "./menu";
import reservationsRouter from "./reservations";
import financeRouter from "./finance";
import customersRouter from "./customers";
import teamRouter from "./team";
import billingRouter from "./billing";
import adminRouter from "./admin";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(dashboardRouter);
router.use(ordersRouter);
router.use(menuRouter);
router.use(reservationsRouter);
router.use(financeRouter);
router.use(customersRouter);
router.use(teamRouter);
router.use(billingRouter);
router.use(adminRouter);

export default router;
