// Economic calendar: short "what it measures" texts (our own wording, VI + EN), keyed by infoKey() of econ-class.mjs.
// Shown in the event detail drawer of /vi|en/tools/economic-calendar (embedded by src/pages/tools/econcal.mjs).
// Deterministic dictionary: no AI, nothing copied from other calendars.

export const INFO = {
  holiday: {
    vi: 'Ngày nghỉ lễ: ngân hàng và sàn giao dịch của nước này đóng cửa, thanh khoản đồng tiền liên quan thường mỏng hơn bình thường.',
    en: 'Public holiday: banks and exchanges of this country are closed, so liquidity in its currency is usually thinner than normal.',
  },
  speech: {
    vi: 'Bài phát biểu hoặc phiên điều trần của một quan chức. Thị trường dò tìm tín hiệu về hướng lãi suất sắp tới; không có số liệu thực tế.',
    en: 'A speech or hearing by an official. Markets look for hints about the next interest-rate moves; there is no figure to report.',
  },
  press_conf: {
    vi: 'Họp báo sau cuộc họp chính sách: người đứng đầu ngân hàng trung ương giải thích quyết định và trả lời câu hỏi, thường làm giá biến động mạnh.',
    en: 'Press conference after the policy meeting: the central bank head explains the decision and takes questions, often moving prices sharply.',
  },
  minutes: {
    vi: 'Biên bản chi tiết cuộc họp chính sách gần nhất, cho thấy mức đồng thuận và những lo ngại của các thành viên về lạm phát và tăng trưởng.',
    en: 'Detailed record of the last policy meeting, showing how united members were and what worried them about inflation and growth.',
  },
  beige_book: {
    vi: 'Báo cáo tổng hợp tình hình kinh tế ở 12 khu vực của Fed, dựa trên phỏng vấn doanh nghiệp và ngân hàng địa phương; ra trước mỗi kỳ họp FOMC.',
    en: 'Summary of business conditions in the 12 Fed districts, based on talks with local firms and banks; published ahead of each FOMC meeting.',
  },
  rate_statement: {
    vi: 'Văn bản giải thích quyết định chính sách tiền tệ và đánh giá triển vọng kinh tế; giọng điệu “diều hâu” hay “bồ câu” ảnh hưởng mạnh tới tỷ giá.',
    en: 'Text explaining the monetary-policy decision and the economic outlook; a hawkish or dovish tone moves the currency strongly.',
  },
  rate_decision: {
    vi: 'Lãi suất điều hành do ngân hàng trung ương quyết định. Tăng lãi suất thường làm đồng tiền mạnh lên, giảm lãi suất thường làm nó yếu đi.',
    en: 'The policy interest rate set by the central bank. A hike usually lifts the currency, a cut usually weakens it.',
  },
  rate_votes: {
    vi: 'Số phiếu của từng thành viên hội đồng chính sách cho các phương án lãi suất; phiếu bất đồng là tín hiệu cho lần điều chỉnh tiếp theo.',
    en: 'How policy committee members voted on the rate; dissenting votes hint at the next change.',
  },
  bill_auction: {
    vi: 'Phiên đấu thầu tín phiếu kho bạc kỳ hạn ngắn. Lợi suất trúng thầu phản ánh kỳ vọng lãi suất ngắn hạn của thị trường.',
    en: 'Auction of short-term government bills. The winning yield reflects what markets expect for short-term rates.',
  },
  bond_auction: {
    vi: 'Phiên đấu thầu trái phiếu chính phủ. Lợi suất trúng thầu và nhu cầu (tỷ lệ đặt mua) cho thấy mức sẵn lòng nắm giữ nợ của nước này.',
    en: 'Government bond auction. The winning yield and demand (bid-to-cover) show how willing investors are to hold this debt.',
  },
  cftc: {
    vi: 'Vị thế ròng của giới đầu cơ trên thị trường tương lai Mỹ theo báo cáo tuần của CFTC (số liệu tính đến thứ Ba, công bố thứ Sáu).',
    en: 'Net speculative positioning in US futures from the weekly CFTC report (data as of Tuesday, released on Friday).',
  },
  opec: {
    vi: 'Cuộc họp của OPEC và các nước liên minh về hạn ngạch khai thác dầu; quyết định cắt hay tăng sản lượng tác động trực tiếp tới giá dầu.',
    en: 'Meeting of OPEC and allied producers on output quotas; cuts or increases move oil prices directly.',
  },
  election: {
    vi: 'Cuộc bầu cử có thể thay đổi chính sách tài khóa và kinh tế, làm tăng biến động của đồng tiền và thị trường chứng khoán nước này.',
    en: 'An election that can change fiscal and economic policy, raising volatility in the currency and local stocks.',
  },
  core_pce: {
    vi: 'Giá chi tiêu tiêu dùng cá nhân, bỏ thực phẩm và năng lượng. Đây là thước đo lạm phát Fed dùng làm mục tiêu 2%.',
    en: 'Personal consumption expenditure prices excluding food and energy. It is the inflation gauge the Fed targets at 2%.',
  },
  pce: {
    vi: 'Chỉ số giá chi tiêu tiêu dùng cá nhân: đo giá mọi khoản người dân chi tiêu, bao quát hơn CPI.',
    en: 'Personal consumption expenditure price index: prices of everything households spend on, broader than the CPI.',
  },
  core_cpi: {
    vi: 'Lạm phát giá tiêu dùng sau khi bỏ các nhóm biến động mạnh (thường là thực phẩm và năng lượng), cho thấy xu hướng giá nền.',
    en: 'Consumer inflation without the most volatile items (usually food and energy), showing the underlying price trend.',
  },
  cpi: {
    vi: 'Đo mức thay đổi giá của một giỏ hàng hóa và dịch vụ tiêu dùng tiêu biểu. Đây là thước đo lạm phát chính mà ngân hàng trung ương theo dõi khi quyết định lãi suất.',
    en: 'Tracks the change in prices of a typical basket of consumer goods and services. It is the main inflation gauge central banks watch when setting interest rates.',
  },
  ppi: {
    vi: 'Giá bán (hoặc giá đầu vào) của nhà sản xuất. Chi phí sản xuất tăng thường được chuyển sang giá tiêu dùng vài tháng sau.',
    en: 'Prices producers charge (or pay for inputs). Higher production costs tend to reach consumer prices a few months later.',
  },
  import_prices: {
    vi: 'Giá hàng nhập khẩu (hoặc xuất khẩu). Giá nhập khẩu tăng đẩy lạm phát trong nước lên, nhất là khi đồng tiền yếu.',
    en: 'Prices of imported (or exported) goods. Rising import prices feed domestic inflation, especially when the currency is weak.',
  },
  inflation_exp: {
    vi: 'Mức lạm phát mà người tiêu dùng hoặc doanh nghiệp dự kiến trong tương lai; kỳ vọng cao có thể tự kéo lạm phát lên.',
    en: 'Inflation that consumers or firms expect ahead; high expectations can push actual inflation up by themselves.',
  },
  gdp_price: {
    vi: 'Chỉ số giảm phát GDP: mức thay đổi giá của toàn bộ hàng hóa và dịch vụ trong GDP, thước đo lạm phát rộng nhất.',
    en: 'GDP deflator: price change across all goods and services in GDP, the broadest inflation measure.',
  },
  gdpnow: {
    vi: 'Ước tính tăng trưởng GDP quý hiện tại theo mô hình của Fed Atlanta, cập nhật sau mỗi đợt số liệu mới; không phải số chính thức.',
    en: 'Atlanta Fed model estimate of current-quarter GDP growth, updated after each new data release; not an official figure.',
  },
  gdp: {
    vi: 'Tổng giá trị hàng hóa và dịch vụ nền kinh tế làm ra. Đây là thước đo rộng nhất về sức khỏe kinh tế; hai quý âm liên tiếp thường được coi là suy thoái.',
    en: 'Total value of goods and services the economy produces. It is the broadest health check; two negative quarters in a row are often called a recession.',
  },
  adp: {
    vi: 'Số việc làm khu vực tư nhân thay đổi theo dữ liệu bảng lương của ADP, ra hai ngày trước báo cáo việc làm chính thức.',
    en: 'Change in private-sector jobs from ADP payroll data, out two days before the official jobs report.',
  },
  nfp: {
    vi: 'Số việc làm mới ngoài ngành nông nghiệp trong tháng. Đây là tin việc làm quan trọng nhất của Mỹ, thường làm USD và vàng biến động mạnh.',
    en: 'Jobs added outside farming during the month. It is the most watched US jobs figure and often moves the dollar and gold sharply.',
  },
  cont_claims: {
    vi: 'Số người tiếp tục nhận trợ cấp thất nghiệp; cho biết người mất việc tìm được việc mới nhanh hay chậm.',
    en: 'People still receiving unemployment benefits; shows how quickly laid-off workers find new jobs.',
  },
  claims: {
    vi: 'Số đơn xin trợ cấp thất nghiệp lần đầu trong tuần. Số liệu tuần nên phản ánh sớm nhất những thay đổi của thị trường lao động.',
    en: 'First-time claims for unemployment benefits in the week. Being weekly, it is the earliest sign of labour-market shifts.',
  },
  claimant: {
    vi: 'Số người nhận trợ cấp thất nghiệp thay đổi trong tháng (Anh); tăng nghĩa là thêm người không có việc làm.',
    en: 'Monthly change in people claiming jobless benefits (UK); a rise means more people out of work.',
  },
  unemployment: {
    vi: 'Tỷ lệ người trong lực lượng lao động đang tìm việc mà chưa có việc. Tỷ lệ thấp cho thấy thị trường lao động khỏe.',
    en: 'Share of the labour force looking for work without a job. A low rate points to a strong labour market.',
  },
  jolts: {
    vi: 'Số vị trí tuyển dụng còn trống (khảo sát JOLTS). Nhiều chỗ trống cho thấy nhu cầu lao động mạnh, có thể đẩy lương lên.',
    en: 'Unfilled job openings (JOLTS survey). Many openings signal strong demand for workers, which can push wages up.',
  },
  job_cuts: {
    vi: 'Số việc làm doanh nghiệp công bố cắt giảm trong tháng; tăng mạnh là dấu hiệu doanh nghiệp đang thắt lưng buộc bụng.',
    en: 'Job cuts announced by employers in the month; a jump signals firms are tightening their belts.',
  },
  earnings: {
    vi: 'Mức tăng thu nhập hoặc chi phí tiền lương của người lao động. Lương tăng nhanh hỗ trợ chi tiêu nhưng cũng gây áp lực lạm phát.',
    en: 'Growth in workers’ pay or labour costs. Fast wage growth supports spending but also adds inflation pressure.',
  },
  productivity: {
    vi: 'Sản lượng làm ra trên mỗi giờ lao động (và chi phí lao động trên mỗi đơn vị sản phẩm); năng suất cao giúp tăng lương mà không đẩy giá.',
    en: 'Output per hour worked (and labour cost per unit of output); higher productivity lets wages rise without lifting prices.',
  },
  employment_change: {
    vi: 'Số người có việc làm thay đổi trong kỳ. Tăng mạnh cho thấy doanh nghiệp đang mở rộng tuyển dụng.',
    en: 'Change in the number of employed people over the period. A strong gain shows firms are hiring.',
  },
  retail_sales: {
    vi: 'Doanh thu của các cửa hàng bán lẻ. Tiêu dùng là động lực lớn của tăng trưởng nên số liệu này phản ánh sức mua của người dân.',
    en: 'Sales at retail stores. Consumer spending drives much of growth, so this shows how much households are buying.',
  },
  pmi_mfg: {
    vi: 'Chỉ số quản lý mua hàng ngành sản xuất, từ khảo sát doanh nghiệp về đơn hàng, sản lượng, tuyển dụng. Trên 50 là mở rộng, dưới 50 là thu hẹp.',
    en: 'Purchasing managers’ index for manufacturing, from a survey on orders, output and hiring. Above 50 means expansion, below 50 contraction.',
  },
  pmi_svc: {
    vi: 'Chỉ số quản lý mua hàng ngành dịch vụ, khu vực chiếm phần lớn nền kinh tế. Trên 50 là mở rộng, dưới 50 là thu hẹp.',
    en: 'Purchasing managers’ index for services, the largest part of the economy. Above 50 means expansion, below 50 contraction.',
  },
  pmi_comp: {
    vi: 'Chỉ số PMI gộp nhiều ngành (sản xuất và dịch vụ, hoặc xây dựng). Trên 50 là hoạt động mở rộng, dưới 50 là thu hẹp.',
    en: 'PMI covering several sectors (manufacturing plus services, or construction). Above 50 means activity is expanding, below 50 shrinking.',
  },
  regional_survey: {
    vi: 'Khảo sát hoạt động doanh nghiệp tại một khu vực hoặc một nhóm chỉ tiêu con; số dương nghĩa là nhiều doanh nghiệp báo cải thiện hơn xấu đi.',
    en: 'Survey of business activity in one region or one sub-index; a positive reading means more firms report improvement than decline.',
  },
  industrial_prod: {
    vi: 'Sản lượng của nhà máy, mỏ và tiện ích (hoặc mức sử dụng công suất). Phản ánh nhanh sức khỏe khu vực công nghiệp.',
    en: 'Output of factories, mines and utilities (or capacity use). A quick read on the industrial sector.',
  },
  durable: {
    vi: 'Đơn đặt hàng các sản phẩm dùng từ 3 năm trở lên như máy móc, xe cộ; báo hiệu kế hoạch đầu tư của doanh nghiệp.',
    en: 'Orders for goods meant to last three years or more, such as machinery and vehicles; a signal of business investment plans.',
  },
  factory_orders: {
    vi: 'Giá trị đơn hàng mới của nhà máy (hoặc máy móc, xây dựng); đơn hàng hôm nay là sản xuất của các tháng tới.',
    en: 'Value of new orders at factories (or for machinery, construction); today’s orders are the coming months’ production.',
  },
  housing: {
    vi: 'Số công trình nhà ở khởi công, giấy phép xây dựng hoặc chi tiêu xây dựng; nhà ở rất nhạy với lãi suất nên báo trước chu kỳ kinh tế.',
    en: 'Housing starts, building permits or construction spending; housing reacts quickly to rates, so it leads the cycle.',
  },
  home_sales: {
    vi: 'Số căn nhà được bán (nhà mới, nhà đã qua sử dụng hoặc hợp đồng chờ hoàn tất), phản ánh sức cầu bất động sản.',
    en: 'Number of homes sold (new, existing or pending contracts), a gauge of housing demand.',
  },
  hpi: {
    vi: 'Mức thay đổi giá nhà; giá nhà tăng làm người dân cảm thấy giàu hơn và thường chi tiêu nhiều hơn.',
    en: 'Change in house prices; rising prices make households feel wealthier and usually spend more.',
  },
  trade_balance: {
    vi: 'Chênh lệch giữa xuất khẩu và nhập khẩu. Thặng dư (số dương) nghĩa là nước ngoài mua đồng tiền này nhiều hơn để trả tiền hàng.',
    en: 'Exports minus imports. A surplus (positive number) means foreigners buy more of this currency to pay for goods.',
  },
  current_account: {
    vi: 'Cán cân vãng lai: thương mại hàng hóa, dịch vụ, thu nhập và chuyển giao với nước ngoài; thâm hụt lớn kéo dài gây áp lực lên đồng tiền.',
    en: 'Current account: trade in goods and services plus income and transfers with the rest of the world; a large lasting deficit weighs on the currency.',
  },
  budget: {
    vi: 'Chênh lệch thu – chi của ngân sách chính phủ (hoặc nợ so với GDP); thâm hụt lớn buộc phải vay nhiều hơn.',
    en: 'Government revenue minus spending (or debt relative to GDP); large deficits mean more borrowing.',
  },
  consumer_conf: {
    vi: 'Khảo sát mức lạc quan của người tiêu dùng về tài chính cá nhân và nền kinh tế; tâm lý tốt thường đi trước chi tiêu cao hơn.',
    en: 'Survey of how upbeat consumers feel about their finances and the economy; good sentiment tends to precede stronger spending.',
  },
  investor_conf: {
    vi: 'Khảo sát kỳ vọng của nhà đầu tư và chuyên gia phân tích về triển vọng kinh tế 6 tháng tới.',
    en: 'Survey of investors and analysts on the economic outlook for the next six months.',
  },
  business_conf: {
    vi: 'Khảo sát doanh nghiệp về tình hình kinh doanh hiện tại và kỳ vọng sắp tới; báo trước xu hướng đầu tư và tuyển dụng.',
    en: 'Survey of firms on current business conditions and expectations; a lead on investment and hiring.',
  },
  leading: {
    vi: 'Chỉ số tổng hợp từ nhiều chỉ báo đi trước, dùng để dự đoán hướng của nền kinh tế trong vài tháng tới.',
    en: 'Composite of forward-looking indicators used to anticipate where the economy heads over the coming months.',
  },
  crude: {
    vi: 'Lượng dầu thô tồn kho thay đổi trong tuần. Tồn kho giảm nhiều hơn dự báo thường đẩy giá dầu lên.',
    en: 'Weekly change in crude oil stocks. A bigger-than-expected draw usually lifts oil prices.',
  },
  natgas: {
    vi: 'Lượng khí tự nhiên trong kho thay đổi trong tuần, ảnh hưởng trực tiếp tới giá khí đốt.',
    en: 'Weekly change in natural gas in storage, a direct driver of gas prices.',
  },
  money_supply: {
    vi: 'Tổng lượng tiền trong nền kinh tế (tiền mặt, tiền gửi…). Cung tiền tăng nhanh có thể báo trước lạm phát.',
    en: 'Total money in the economy (cash, deposits…). Fast growth can foreshadow inflation.',
  },
  credit: {
    vi: 'Lượng tín dụng mới cho hộ gia đình và doanh nghiệp (vay tiêu dùng, thế chấp…); cho biết nhu cầu vay và sức chi tiêu.',
    en: 'New credit to households and firms (consumer loans, mortgages…); shows demand for borrowing and spending power.',
  },
  income_spending: {
    vi: 'Thu nhập và chi tiêu của hộ gia đình; chi tiêu tiêu dùng chiếm phần lớn GDP ở các nền kinh tế phát triển.',
    en: 'Household income and spending; consumer spending makes up most of GDP in developed economies.',
  },
  reserves: {
    vi: 'Dự trữ ngoại hối và tài sản dự trữ của ngân hàng trung ương; thay đổi lớn có thể cho thấy hoạt động can thiệp tỷ giá.',
    en: 'The central bank’s foreign-exchange and other reserve assets; big swings can reveal currency intervention.',
  },
  balance_sheet: {
    vi: 'Quy mô bảng cân đối của ngân hàng trung ương (hoặc dự trữ của các ngân hàng gửi tại đó); co lại nghĩa là đang rút bớt tiền khỏi hệ thống.',
    en: 'Size of the central bank’s balance sheet (or the reserves banks hold there); shrinking means money is being drained from the system.',
  },
  commodity: {
    vi: 'Giá các mặt hàng xuất khẩu chính như quặng, than, nông sản; giá tăng cải thiện thu nhập xuất khẩu và thường hỗ trợ đồng tiền.',
    en: 'Prices of key exports such as ores, coal and farm goods; rising prices lift export income and usually support the currency.',
  },
  capex: {
    vi: 'Chi tiêu đầu tư (máy móc, nhà xưởng) hoặc lợi nhuận của doanh nghiệp; doanh nghiệp đầu tư nhiều khi tự tin vào triển vọng.',
    en: 'Business investment in equipment and buildings, or company profits; firms invest more when they trust the outlook.',
  },
  vehicle_sales: {
    vi: 'Số xe bán ra hoặc đăng ký mới trong tháng, một chỉ báo nhanh về sức mua hàng giá trị lớn của người dân.',
    en: 'Vehicles sold or newly registered in the month, a quick read on household demand for big-ticket items.',
  },
  dairy: {
    vi: 'Giá sản phẩm sữa trong phiên đấu giá Global Dairy Trade; sữa là mặt hàng xuất khẩu lớn của New Zealand nên tác động tới NZD.',
    en: 'Dairy prices at the Global Dairy Trade auction; dairy is a major New Zealand export, so it affects the NZD.',
  },
};
