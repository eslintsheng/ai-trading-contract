import express from 'express';
import cors from 'cors';
import { PriceMonitor } from './services/PriceMonitor.js';
import { TrendAnalyzer } from './services/TrendAnalyzer.js';
import { StrategyEngine } from './core/StrategyEngine.js';
import { TradingExecutor } from './core/TradingExecutor.js';
import { config } from './config/config.js';
import { logger } from './utils/logger.js';

/**
 * 主交易机器人
 * 整合所有模块，实现完整的自动化交易流程
 */
class TradingBot {
  constructor() {
    this.priceMonitor = new PriceMonitor();
    this.trendAnalyzer = new TrendAnalyzer();
    this.strategyEngine = new StrategyEngine();
    this.tradingExecutor = new TradingExecutor();
    this.isRunning = false;
    this.app = express();
    
    this.setupServer();
  }

  /**
   * 设置 Express 服务器（用于 API 和日志查看）
   */
  setupServer() {
    this.app.use(cors());
    this.app.use(express.json());

    // 健康检查
    this.app.get('/health', (req, res) => {
      res.json({ 
        status: 'running',
        timestamp: Date.now(),
      });
    });

    // 获取当前状态
    this.app.get('/status', (req, res) => {
      res.json({
        isRunning: this.isRunning,
        currentPrice: this.priceMonitor.getCurrentPrice(),
        position: this.strategyEngine.getCurrentPosition(),
        priceHistory: this.priceMonitor.getPriceHistory(20),
      });
    });

    // 启动服务器
    this.app.listen(config.server.port, () => {
      logger.info(`🌐 API 服务器运行在端口 ${config.server.port}`);
    });
  }

  /**
   * 启动交易机器人
   */
  async start() {
    if (this.isRunning) {
      logger.warn('交易机器人已在运行');
      return;
    }

    logger.info('\n' + '='.repeat(60));
    logger.info('🤖 Web3 AI 交易机器人启动中...');
    logger.info('='.repeat(60) + '\n');

    // 1. 初始化 AI 模型
    await this.trendAnalyzer.initialize();

    // 2. 注册价格更新监听器
    this.priceMonitor.onPriceUpdate((priceData) => {
      this.handlePriceUpdate(priceData);
    });

    // 3. 启动价格监听
    this.priceMonitor.start().catch(error => {
      logger.error(`价格监听启动失败: ${error.message}`);
    });

    this.isRunning = true;
    logger.info('✅ 交易机器人已启动\n');
  }

  /**
   * 处理价格更新
   */
  async handlePriceUpdate(priceData) {
    try {
      // 1. 获取价格历史
      const priceHistory = this.priceMonitor.getPriceHistory();
      
      if (priceHistory.length < 10) {
        return; // 数据不足，等待更多数据
      }

      // 2. AI 趋势分析
      const trendAnalysis = await this.trendAnalyzer.analyzeTrend(priceHistory);
      
      if (trendAnalysis) {
        logger.info(`\n📊 AI 分析结果:`);
        logger.info(`   信号: ${trendAnalysis.signal}`);
        logger.info(`   置信度: ${(trendAnalysis.confidence * 100).toFixed(1)}%`);
        logger.info(`   原因: ${trendAnalysis.reason}`);
        if (trendAnalysis.indicators) {
          logger.info(`   RSI: ${trendAnalysis.indicators.rsi?.toFixed(2) || 'N/A'}`);
          logger.info(`   MACD: ${trendAnalysis.indicators.macd?.toFixed(2) || 'N/A'}`);
        }
      }

      // 3. 策略分析
      const signal = this.strategyEngine.analyze(trendAnalysis, priceData);
      
      if (signal) {
        // 4. 执行交易
        const result = await this.tradingExecutor.executeSignal(signal);
        
        // 5. 更新持仓状态
        this.strategyEngine.updatePosition(signal);

        // 6. 如果有持仓，设置止盈止损
        const position = this.strategyEngine.getCurrentPosition();
        if (position && signal.action === 'OPEN') {
          await this.tradingExecutor.setStopLossTakeProfit({
            entryPrice: position.entryPrice.toNumber(),
            size: position.size.toNumber(),
            side: position.side,
          });
        }
      }

      // 7. 检查挂单是否触发
      const currentPrice = priceData.price;
      const triggeredOrders = this.strategyEngine.checkPendingOrders(currentPrice);
      
      if (triggeredOrders.length > 0) {
        for (const order of triggeredOrders) {
          await this.tradingExecutor.executeSignal({
            action: 'OPEN',
            side: order.side,
            price: order.price,
            size: order.size,
            reason: '挂单触发',
          });
        }
      }

    } catch (error) {
      logger.error(`处理价格更新错误: ${error.message}`);
    }
  }

  /**
   * 停止交易机器人
   */
  stop() {
    this.isRunning = false;
    this.priceMonitor.stop();
    logger.info('交易机器人已停止');
  }
}

// 启动机器人
const bot = new TradingBot();
bot.start().catch(error => {
  logger.error(`启动失败: ${error.message}`);
  process.exit(1);
});

// 优雅退出
process.on('SIGINT', () => {
  logger.info('\n收到退出信号，正在关闭...');
  bot.stop();
  process.exit(0);
});

process.on('SIGTERM', () => {
  logger.info('\n收到终止信号，正在关闭...');
  bot.stop();
  process.exit(0);
});
